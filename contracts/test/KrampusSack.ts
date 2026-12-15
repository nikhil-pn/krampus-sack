import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, EV, SLOTS } from "../shared/replay";

const UNIT = 1_000_000n;

type Ctx = { sack: any; token: any; sackAddr: string; tokenAddr: string };

async function deploy(): Promise<Ctx> {
  const token: any = await (await ethers.getContractFactory("TestConfidentialUSD")).deploy();
  const tokenAddr = await token.getAddress();
  const sack: any = await (await ethers.getContractFactory("KrampusSack")).deploy(tokenAddr);
  const sackAddr = await sack.getAddress();
  await (await token.mint(sackAddr, 1_000_000n * 1_000_000n)).wait(); // house treasury
  return { sack, token, sackAddr, tokenAddr };
}

async function play(ctx: Ctx, who: HardhatEthersSigner, id: bigint, reach: boolean, plan: number) {
  const enc = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).addBool(reach).add8(plan).encrypt();
  return (await ctx.sack.connect(who).playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
}

async function dec8(ctx: Ctx, who: HardhatEthersSigner, h: string) {
  return Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, ctx.sackAddr, who));
}

async function newGame(ctx: Ctx, who: HardhatEthersSigner): Promise<bigint> {
  await (await ctx.sack.connect(who).newGame()).wait();
  return ctx.sack.lastGameOf(who.address);
}

async function publicClear(handles: string[]): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < handles.length; i += 16) {
    const chunk = handles.slice(i, i + 16);
    const res = await fhevm.publicDecrypt(chunk);
    for (const h of chunk) out.push(Number(res.clearValues[h]));
  }
  return out;
}

/// Open + crown + reveal, then replay with the elves' revealed thresholds and the final hauls.
async function finishAndReplay(ctx: Ctx, who: HardhatEthersSigner, id: bigint) {
  await (await ctx.sack.connect(who).openSack(id)).wait();
  const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
  const seat = Number(Object.values(pub.clearValues)[0]);
  await (await ctx.sack.crown(id, seat, pub.decryptionProof)).wait();
  await (await ctx.sack.connect(who).revealSack(id)).wait();
  const [o, e, p] = await ctx.sack.historyHandles(id);
  const [th, hl] = await ctx.sack.seatHandles(id);
  const clear = await publicClear([...o, ...e, ...p, th[1], th[2], th[3], ...hl]);
  const thresholds = [0, ...clear.slice(48, 51)];
  const hauls = clear.slice(51, 55);
  const rep = replay(clear.slice(0, SLOTS), clear.slice(SLOTS, 2 * SLOTS), clear.slice(2 * SLOTS, 48), thresholds, hauls);
  return { seat, rep, thresholds, hauls };
}

describe("replay (pure)", () => {
  // a sack with no Krampus and all small gifts: r = 6 everywhere
  const calm = Array(SLOTS).fill(6);
  const allSmall = Array(SLOTS).fill(EV.SMALL);
  const noPlans = Array(SLOTS).fill(4);
  // while the guest leads (or ties), elves 1/2/3 aim d = 3/2/1 seats ahead: at the guest's next slot
  const rulePlans = noPlans.map((v, i) => (i % 4 === 0 ? v : 4 - (i % 4)));

  it("accepts an honest history and derives the winner", () => {
    const r = replay(calm, allSmall, rulePlans, [0, 99, 99, 99], [8, 8, 8, 8]);
    expect(r.ok).to.equal(true);
    expect(r.hauls).to.deep.equal([8, 8, 8, 8]);
    expect(r.winner).to.equal(0); // ties go to the guest
  });

  it("flags a tampered event and a tampered final haul", () => {
    const ev = allSmall.slice();
    ev[5] = EV.BIG;
    expect(replay(calm, ev, noPlans).mismatches).to.deep.equal([5]);
    const bad = replay(calm, allSmall, rulePlans, [0, 99, 99, 99], [8, 8, 9, 8]);
    expect(bad.ok).to.equal(false);
    expect(bad.haulMismatches).to.deep.equal([2]);
  });

  it("elves target the guest only when the guest is strictly ahead; ties go to the later seat", () => {
    // everyone draws coal: all hauls stay 0, so every round the target is elf 3 (Grub), not the guest:
    // elf 1 aims d=2 (Grub's slot), elf 2 d=1, Grub itself throws Krampus out (plan 4)
    const sack = Array(SLOTS).fill(5); // draw 5: coal in every round (Krampus is r < 2 + round <= 5)
    const ev = Array(SLOTS).fill(EV.COAL);
    const plans = noPlans.slice();
    for (let r = 0; r < 4; r++) { plans[r * 4 + 1] = 2; plans[r * 4 + 2] = 1; plans[r * 4 + 3] = 4; }
    expect(replay(sack, ev, plans, [0, 99, 99, 99]).ok).to.equal(true);
    // the old rule (ties to the guest: elf 1 d=3, elf 2 d=2, elf 3 d=1) is now a mismatch
    const old = noPlans.slice();
    for (let r = 0; r < 4; r++) { old[r * 4 + 1] = 3; old[r * 4 + 2] = 2; old[r * 4 + 3] = 1; }
    expect(replay(sack, ev, old, [0, 99, 99, 99]).planMismatches.length).to.equal(12);
  });

  it("checks elf bell plans follow the aim-at-the-leader rule", () => {
    // the guest's small gift puts them strictly ahead each round → the target is the guest (seat 0):
    // elf 1 aims d=3, elf 2 d=2, elf 3 d=1
    const plans = noPlans.slice();
    for (let r = 0; r < 4; r++) { plans[r * 4 + 1] = 3; plans[r * 4 + 2] = 2; plans[r * 4 + 3] = 1; }
    expect(replay(calm, allSmall, plans, [0, 99, 99, 99]).ok).to.equal(true);
    plans[5] = 1;
    expect(replay(calm, allSmall, plans, [0, 99, 99, 99]).planMismatches).to.deep.equal([5]);
  });

  it("derives elf stays from thresholds: an elf that 'reached' past its threshold is caught", () => {
    // elf 1 has threshold 4: after two small gifts (haul 4) it must stay in rounds 3 and 4
    const honest = allSmall.slice();
    honest[2 * 4 + 1] = EV.STAYED;
    honest[3 * 4 + 1] = EV.STAYED;
    expect(replay(calm, honest, rulePlans, [0, 4, 99, 99], undefined, { chase: false }).ok).to.equal(true);
    expect(replay(calm, allSmall, rulePlans, [0, 4, 99, 99], undefined, { chase: false }).mismatches).to.deep.equal([9, 13]);
  });

  it("v7 elves chase the leader: behind the top haul an elf keeps reaching past its threshold; level with it, it stops", () => {
    // every seat gets small gifts: the guest (who draws first) always leads, so elf 1 (threshold 4) keeps reaching
    expect(replay(calm, allSmall, rulePlans, [0, 4, 99, 99]).mismatches).to.deep.equal([]);
    const honestV6 = allSmall.slice();
    honestV6[2 * 4 + 1] = EV.STAYED;
    honestV6[3 * 4 + 1] = EV.STAYED;
    expect(replay(calm, honestV6, rulePlans, [0, 4, 99, 99]).mismatches).to.deep.equal([9, 13]); // stopping early is caught
    // the guest stays by the fire (haul 1, 2, 3, 4): in round 3 elf 1 has 4, level with the top haul, so it stops
    const guestStays = allSmall.map((e, i) => (i % 4 === 0 ? EV.STAYED : e));
    const elfStops = guestStays.slice();
    elfStops[9] = EV.STAYED;
    elfStops[13] = EV.STAYED;
    expect(replay(calm, elfStops, rulePlans, [0, 4, 99, 99]).mismatches).to.deep.equal([]);
  });

  it("the bell re-plants Krampus into the named slot; plan 4 throws him out", () => {
    const sack = calm.slice();
    sack[0] = 0; // guest draws Krampus in round 1
    const ev = allSmall.slice();
    ev[0] = EV.KRAMPUS_SLIPPED;
    const plans = noPlans.slice();
    plans[0] = 2; // into elf 2's slot (slot 2)
    ev[2] = EV.KRAMPUS_SLIPPED; // elf 2 still has its bell, so it slips him on too
    plans[2] = 4; // ...out of the sack
    const r = replay(sack, ev, plans);
    expect(r.ok, JSON.stringify(r.mismatches)).to.equal(true);
    expect(r.steps[0].replantedInto).to.equal(2);
    expect(r.steps[2].replantedInto).to.equal(undefined);
  });
});

describe("KrampusSack", function () {
  let ctx: Ctx;
  let alice: HardhatEthersSigner, bob: HardhatEthersSigner;

  before(async function () {
    if (!fhevm.isMock) this.skip();
    [, alice, bob] = await ethers.getSigners();
  });
  beforeEach(async () => {
    ctx = await deploy();
  });

  it("plays a full game: 4 rounds, private results, winner-only reveal, confidential payout, verified replay", async () => {
    const id = await newGame(ctx, alice);
    for (let r = 0; r < 4; r++) {
      const rc = await play(ctx, alice, id, true, 1 + (r % 3));
      expect(rc.gasUsed).to.be.lessThan(16_000_000n);
      const [haulH, , , whisperH, mine] = await ctx.sack.guestHandles(id);
      const ev = await dec8(ctx, alice, mine[r]);
      expect(ev).to.be.within(0, 5); // reached, so never "stayed"
      expect(await dec8(ctx, alice, haulH)).to.be.within(0, 60);
      expect(await dec8(ctx, alice, whisperH)).to.be.within(1, 3);
    }
    const [haulH] = await ctx.sack.guestHandles(id);
    const haul = await dec8(ctx, alice, haulH);

    await (await ctx.sack.connect(alice).openSack(id)).wait();
    const winnerH = await ctx.sack.winnerHandle(id);
    const pub = await fhevm.publicDecrypt([winnerH]);
    const winnerSeat = Number(Object.values(pub.clearValues)[0]);
    await (await ctx.sack.connect(bob).crown(id, winnerSeat, pub.decryptionProof)).wait(); // anyone can crown
    const info = await ctx.sack.gameInfo(id);
    expect(info.status).to.equal(3n);
    expect(info.winnerSeat).to.equal(BigInt(winnerSeat));
    expect(await ctx.sack.crowns(alice.address)).to.equal(winnerSeat === 0 ? 1n : 0n);

    // payout: the guest's haul in cUSDT, tripled if the guest won, readable only by the guest
    const balH = await ctx.token.confidentialBalanceOf(alice.address);
    const bal = await fhevm.userDecryptEuint(FhevmType.euint64, balH, ctx.tokenAddr, alice);
    expect(bal).to.equal(BigInt(haul) * UNIT * (winnerSeat === 0 ? 3n : 1n));

    // optional full reveal + replay check, elves included
    await (await ctx.sack.connect(alice).revealSack(id)).wait();
    const [origin, events, plans] = await ctx.sack.historyHandles(id);
    const [th, hl] = await ctx.sack.seatHandles(id);
    const clear = await publicClear([...origin, ...events, ...plans, th[1], th[2], th[3], ...hl]);
    const rep = replay(clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48), [0, ...clear.slice(48, 51)], clear.slice(51, 55));
    expect(rep.mismatches).to.deep.equal([]);
    expect(rep.haulMismatches).to.deep.equal([]);
    expect(rep.elvesChecked).to.equal(true);
    expect(rep.hauls[0]).to.equal(haul);
    expect(rep.winner).to.equal(winnerSeat);
  });

  it("staying banks the haul: +1 per round by the fire, and the stay is permanent", async () => {
    const id = await newGame(ctx, alice);
    await play(ctx, alice, id, false, 0);
    await play(ctx, alice, id, true, 0); // trying to reach again does nothing once stayed
    const [haulH, , activeH, , mine] = await ctx.sack.guestHandles(id);
    expect(await dec8(ctx, alice, haulH)).to.equal(2);
    expect(await dec8(ctx, alice, mine[0])).to.equal(EV.STAYED);
    expect(await dec8(ctx, alice, mine[1])).to.equal(EV.STAYED);
    expect(await fhevm.userDecryptEbool(activeH, ctx.sackAddr, alice)).to.equal(false);
  });

  it("only the guest can play, open or reveal their game; nobody else can decrypt the guest's haul", async () => {
    const id = await newGame(ctx, alice);
    const enc = await fhevm.createEncryptedInput(ctx.sackAddr, bob.address).addBool(true).add8(1).encrypt();
    await expect(ctx.sack.connect(bob).playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    await expect(ctx.sack.connect(bob).openSack(id)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    await play(ctx, alice, id, true, 1);
    const [haulH] = await ctx.sack.guestHandles(id);
    let denied = false;
    try { await dec8(ctx, bob, haulH); } catch { denied = true; }
    expect(denied).to.equal(true);
  });

  it("cannot open before the sack is empty, play after it is empty, or crown twice", async () => {
    const id = await newGame(ctx, alice);
    await expect(ctx.sack.connect(alice).openSack(id)).to.be.revertedWithCustomError(ctx.sack, "SackNotEmpty");
    for (let r = 0; r < 4; r++) await play(ctx, alice, id, true, 2);
    const enc = await fhevm.createEncryptedInput(ctx.sackAddr, alice.address).addBool(true).add8(1).encrypt();
    await expect(ctx.sack.connect(alice).playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).to.be.revertedWithCustomError(ctx.sack, "SackEmpty");
    await (await ctx.sack.connect(alice).openSack(id)).wait();
    const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
    const seat = Number(Object.values(pub.clearValues)[0]);
    await expect(ctx.sack.crown(id, (seat + 1) % 4, pub.decryptionProof)).to.be.reverted; // wrong clear value
    await (await ctx.sack.crown(id, seat, pub.decryptionProof)).wait();
    await expect(ctx.sack.crown(id, seat, pub.decryptionProof)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
  });

  it("history stays private unless the guest reveals it", async () => {
    const id = await newGame(ctx, alice);
    for (let r = 0; r < 4; r++) await play(ctx, alice, id, true, 3);
    await (await ctx.sack.connect(alice).openSack(id)).wait();
    const [origin] = await ctx.sack.historyHandles(id);
    let denied = false;
    try { await fhevm.publicDecrypt([origin[0]]); } catch { denied = true; }
    expect(denied).to.equal(true);
    await expect(ctx.sack.connect(alice).revealSack(id)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus"); // crown first
  });

  it("replays many games consistently, elves included; each payout is haul × 3 on a win, × 1 on a loss", async function () {
    this.timeout(600_000);
    let paidSoFar = 0n;
    const seen = new Set<string>();
    for (let g = 0; g < 6; g++) {
      const id = await newGame(ctx, alice);
      for (let r = 0; r < 4; r++) await play(ctx, alice, id, r < g, 1 + ((g + r) % 4)); // g=0 stays at once, g≥4 always reaches
      const { seat, rep, thresholds } = await finishAndReplay(ctx, alice, id);
      expect(rep.ok, `game ${g}: ${JSON.stringify(rep)}`).to.equal(true);
      expect(rep.winner).to.equal(seat);
      for (const t of thresholds.slice(1)) expect(t).to.be.within(6, 13);
      const bal = await fhevm.userDecryptEuint(FhevmType.euint64, await ctx.token.confidentialBalanceOf(alice.address), ctx.tokenAddr, alice);
      expect(bal - paidSoFar, `game ${g}`).to.equal(BigInt(rep.hauls[0]) * UNIT * (seat === 0 ? 3n : 1n));
      paidSoFar = bal;
      seen.add(seat === 0 ? "win" : "loss");
    }
    expect(seen.size).to.be.greaterThan(0);
  });

  it("thresholds and final hauls stay private until the guest reveals", async () => {
    const id = await newGame(ctx, alice);
    for (let r = 0; r < 4; r++) await play(ctx, alice, id, true, 1);
    await (await ctx.sack.connect(alice).openSack(id)).wait();
    const [th, hl] = await ctx.sack.seatHandles(id);
    for (const h of [th[1], hl[2]]) {
      let denied = false;
      try { await fhevm.publicDecrypt([h]); } catch { denied = true; }
      expect(denied).to.equal(true);
    }
    // and the guest cannot user-decrypt an elf's threshold either
    let denied = false;
    try { await dec8(ctx, alice, th[1]); } catch { denied = true; }
    expect(denied).to.equal(true);
  });

  it("caps paid games at 10 per guest per day; the 11th game still plays but pays nothing", async function () {
    this.timeout(600_000);
    let last = 0n;
    for (let g = 0; g < 11; g++) {
      const id = await newGame(ctx, alice);
      for (let r = 0; r < 4; r++) await play(ctx, alice, id, false, 4); // stay at once: haul 4, cheap and deterministic
      const tx = await (await ctx.sack.connect(alice).openSack(id)).wait();
      const ev = tx.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "SackOpened");
      expect(ev.args.paid, `game ${g}`).to.equal(g < 10);
      const bal = await fhevm.userDecryptEuint(FhevmType.euint64, await ctx.token.confidentialBalanceOf(alice.address), ctx.tokenAddr, alice);
      if (g === 10) expect(bal).to.equal(last);
      last = bal;
    }
  });

  it("a different guest's games and payouts are independent", async () => {
    const a = await newGame(ctx, alice);
    const b = await newGame(ctx, bob);
    expect(a).to.not.equal(b);
    await play(ctx, bob, b, false, 4);
    await expect(play(ctx, alice, b, true, 1)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    const [haulH] = await ctx.sack.guestHandles(b);
    expect(await dec8(ctx, bob, haulH)).to.equal(1);
  });
});
