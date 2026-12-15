import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, checkLayout, SLOTS } from "../shared/replay";

// Hiding places: every sack hides one sure Krampus and one sure jackpot among the guest's four gifts.
// A fresh sack gets house hiding places (FHE random); in a duel the challenger seals them for the rival.
// The guest learns them, with a private recap (rank, ambushes), only when their own sack is open.

const UNIT = 1_000_000n;
const EV = { COAL: 0, SMALL: 1, BIG: 2, JACKPOT: 3, SLIPPED: 4, TOOK: 5, STAYED: 6 };

type Ctx = { sack: any; token: any; sackAddr: string; tokenAddr: string };

/** v7: the rival seals hiding places for the challenger's sack when accepting. */
async function acc(ctx: { sack: any; sackAddr: string }, who: HardhatEthersSigner, id: bigint | number, trap = 1, treat = 3) {
  const e = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).add8(trap).add8(treat).encrypt();
  return ctx.sack.connect(who).acceptDuel(id, e.handles[0], e.handles[1], e.inputProof);
}

async function deploy(): Promise<Ctx> {
  const token: any = await (await ethers.getContractFactory("TestConfidentialUSD")).deploy();
  const tokenAddr = await token.getAddress();
  const sack: any = await (await ethers.getContractFactory("KrampusSack")).deploy(tokenAddr);
  const sackAddr = await sack.getAddress();
  await (await token.mint(sackAddr, 1_000_000n * UNIT)).wait();
  return { sack, token, sackAddr, tokenAddr };
}

async function play(ctx: Ctx, who: HardhatEthersSigner, id: bigint, reach: boolean, plan: number) {
  const enc = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).addBool(reach).add8(plan).encrypt();
  return (await ctx.sack.connect(who).playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
}

async function newGame(ctx: Ctx, who: HardhatEthersSigner): Promise<bigint> {
  await (await ctx.sack.connect(who).newGame()).wait();
  return ctx.sack.lastGameOf(who.address);
}

async function offer(ctx: Ctx, who: HardhatEthersSigner, id: bigint, trap: number, treat: number) {
  const enc = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).add8(trap).add8(treat).encrypt();
  return (await ctx.sack.connect(who).offerDuel(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
}

async function accept(ctx: Ctx, who: HardhatEthersSigner, id: bigint, trap = 1, treat = 3): Promise<bigint> {
  await (await acc(ctx, who, id, trap, treat)).wait();
  return ctx.sack.lastGameOf(who.address);
}

async function crown(ctx: Ctx, id: bigint) {
  const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
  await (await ctx.sack.crown(id, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait();
}

async function finish(ctx: Ctx, who: HardhatEthersSigner, id: bigint, moves: [boolean, number][]) {
  for (const [reach, plan] of moves) await play(ctx, who, id, reach, plan);
  await (await ctx.sack.connect(who).openSack(id)).wait();
  await crown(ctx, id);
}

const dec8 = (ctx: Ctx, h: string, who: HardhatEthersSigner) => fhevm.userDecryptEuint(FhevmType.euint8, h, ctx.sackAddr, who).then(Number);
async function denied(ctx: Ctx, h: string, who: HardhatEthersSigner) {
  try { await dec8(ctx, h, who); return false; } catch { return true; }
}

async function revealed(ctx: Ctx, id: bigint) {
  const [o, e, p] = await ctx.sack.historyHandles(id);
  const [th, hl] = await ctx.sack.seatHandles(id);
  const [trap, treat] = await ctx.sack.recapHandles(id);
  const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl, trap, treat];
  const clear: number[] = [];
  for (let i = 0; i < all.length; i += 16) {
    const res = await fhevm.publicDecrypt(all.slice(i, i + 16));
    for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
  }
  return { origin: clear.slice(0, 16), events: clear.slice(16, 32), plans: clear.slice(32, 48), thresholds: [0, ...clear.slice(48, 51)], hauls: clear.slice(51, 55), trap: clear[55], treat: clear[56] };
}

const REACH: [boolean, number][] = [[true, 1], [true, 2], [true, 3], [true, 1]];
const MIXED: [boolean, number][] = [[true, 2], [true, 3], [false, 0], [false, 0]];

describe("Hiding places, sealed dares and the private recap", function () {
  let ctx: Ctx;
  let alice: HardhatEthersSigner, bob: HardhatEthersSigner, carol: HardhatEthersSigner;

  before(async function () {
    if (!fhevm.isMock) this.skip();
    [, alice, bob, carol] = await ethers.getSigners();
  });
  beforeEach(async () => {
    ctx = await deploy();
  });

  it("every fresh sack hides one Krampus and one jackpot among the guest's 4 gifts (house places, checked after reveal)", async function () {
    this.timeout(600_000);
    const seenTrap = new Set<number>();
    for (let i = 0; i < 5; i++) {
      const id = await newGame(ctx, alice);
      await finish(ctx, alice, id, i % 2 ? REACH : MIXED);
      await (await ctx.sack.connect(alice).revealSack(id)).wait();
      const r = await revealed(ctx, id);
      expect(r.trap).to.be.within(0, 3);
      expect(r.treat).to.be.within(0, 3);
      expect(r.treat).to.not.equal(r.trap);
      expect(r.origin[4 * r.trap]).to.equal(0); // Krampus in any round
      expect(r.origin[4 * r.treat]).to.equal(15); // the jackpot
      expect(checkLayout(r.origin, r.trap, r.treat)).to.equal(true);
      const rep = replay(r.origin, r.events, r.plans, r.thresholds, r.hauls);
      expect(rep.ok).to.equal(true);
      const [, , , ambH] = await ctx.sack.recapHandles(id);
      expect(await dec8(ctx, ambH, alice)).to.equal(rep.ambush); // the private recap's ambush bits match the replay exactly
      seenTrap.add(r.trap);
    }
    expect(seenTrap.size).to.be.greaterThan(1); // the house places are random, not fixed
  });

  it("a guest who reaches in all four rounds always meets Krampus, and finds the jackpot unless an elf ambushed that gift", async function () {
    this.timeout(300_000);
    for (let i = 0; i < 3; i++) {
      const id = await newGame(ctx, alice);
      for (const [reach, plan] of REACH) await play(ctx, alice, id, reach, plan);
      const [, , , , mine] = await ctx.sack.guestHandles(id);
      const evs: number[] = [];
      for (const h of mine) evs.push(await dec8(ctx, h, alice)); // one at a time: the mock coprocessor rejects parallel decrypts
      expect(evs.some((e) => e === EV.SLIPPED || e === EV.TOOK)).to.equal(true);
      // The recap explains the night: Krampus sat in the trap gift, and the jackpot gift paid 15
      // unless an elf's bell dropped Krampus onto it first (an ambush bit for that round).
      await (await ctx.sack.connect(alice).openSack(id)).wait();
      const [t, j, , a] = await ctx.sack.recapHandles(id);
      const trap = await dec8(ctx, t, alice), treat = await dec8(ctx, j, alice), ambush = await dec8(ctx, a, alice);
      expect([EV.SLIPPED, EV.TOOK]).to.include(evs[trap]);
      if (((ambush >> treat) & 1) === 0) expect(evs[treat]).to.equal(EV.JACKPOT);
      else expect([EV.SLIPPED, EV.TOOK]).to.include(evs[treat]);
    }
  });

  it("the recap is private: the guest reads trap, treat, rank and ambushes only after openSack; nobody else before reveal", async () => {
    const id = await newGame(ctx, alice);
    for (const [reach, plan] of MIXED) await play(ctx, alice, id, reach, plan);
    const [trap, treat] = await ctx.sack.recapHandles(id);
    expect(await denied(ctx, trap, alice)).to.equal(true);
    expect(await denied(ctx, treat, alice)).to.equal(true);
    await (await ctx.sack.connect(alice).openSack(id)).wait();
    await crown(ctx, id);
    const [t2, j2, rank, ambush] = await ctx.sack.recapHandles(id);
    const [vt, vj, vr, va] = [await dec8(ctx, t2, alice), await dec8(ctx, j2, alice), await dec8(ctx, rank, alice), await dec8(ctx, ambush, alice)];
    expect(vt).to.not.equal(vj);
    expect(vr).to.be.within(1, 4);
    expect(va).to.be.within(0, 15);
    for (const h of [t2, j2, rank, ambush]) expect(await denied(ctx, h, bob)).to.equal(true);
    let pubDenied = false;
    try { await fhevm.publicDecrypt([t2]); } catch { pubDenied = true; }
    expect(pubDenied).to.equal(true);
    // rank = 1 + elves strictly ahead, checked against the revealed hauls
    await (await ctx.sack.connect(alice).revealSack(id)).wait();
    const r = await revealed(ctx, id);
    expect(vr).to.equal(1 + r.hauls.slice(1).filter((h) => h > r.hauls[0]).length);
    expect([vt, vj]).to.deep.equal([r.trap, r.treat]);
    // an ambushed round is one where the guest met Krampus or was by the fire (never a gift)
    for (let k = 0; k < 4; k++) if (va & (1 << k)) expect([EV.SLIPPED, EV.TOOK, EV.STAYED]).to.include(r.events[4 * k]);
  });

  it("a sealed dare decides the rival's gifts: jackpot in gift 1, Krampus in gift 2 (bell rings)", async () => {
    const a = await newGame(ctx, alice);
    await offer(ctx, alice, a, 1, 0); // Krampus in round index 1, jackpot in round index 0
    const b = await accept(ctx, bob, a);
    await play(ctx, bob, b, true, 2);
    await play(ctx, bob, b, true, 3);
    const [haul, , , , mine] = await ctx.sack.guestHandles(b);
    expect(await dec8(ctx, mine[0], bob)).to.equal(EV.JACKPOT);
    expect(await dec8(ctx, mine[1], bob)).to.equal(EV.SLIPPED); // bob still held his bell
    expect(await dec8(ctx, haul, bob)).to.equal(15);
  });

  it("dare values are normalised: 7 becomes 3, and a clash moves the jackpot one gift on", async () => {
    const a = await newGame(ctx, alice);
    await offer(ctx, alice, a, 7, 3);
    const [dt, dj] = await ctx.sack.dareHandles(a);
    expect(await dec8(ctx, dt, alice)).to.equal(3); // the challenger can read what they sealed
    expect(await dec8(ctx, dj, alice)).to.equal(0); // 3 clashed with the trap: (3 + 1) & 3
  });

  it("the rival learns the challenger's hiding places only when their own sack is open; the challenger never sees the rival's haul", async () => {
    const a = await newGame(ctx, alice);
    await offer(ctx, alice, a, 2, 3);
    const b = await accept(ctx, carol, a);
    const [dt] = await ctx.sack.dareHandles(a);
    expect(await denied(ctx, dt, carol)).to.equal(true);
    await finish(ctx, carol, b, MIXED);
    const [t, j] = await ctx.sack.recapHandles(b);
    expect(t).to.equal(dt); // the rival's recap holds the sealed handles themselves
    expect(await dec8(ctx, t, carol)).to.equal(2);
    expect(await dec8(ctx, j, carol)).to.equal(3);
    const [hb] = await ctx.sack.guestHandles(b);
    expect(await denied(ctx, hb, alice)).to.equal(true);
  });

  it("revealSack publishes the hiding places; the rival's elf gifts are the challenger's handles and replay with the sealed places", async function () {
    this.timeout(300_000);
    const a = await newGame(ctx, alice);
    await offer(ctx, alice, a, 0, 3);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, REACH);
    await finish(ctx, bob, b, REACH);
    const [, , , result] = await ctx.sack.duelInfo(a);
    const pub = await fhevm.publicDecrypt([result]);
    await (await ctx.sack.settleDuel(a, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait();
    await (await ctx.sack.connect(bob).revealSack(b)).wait();
    const r = await revealed(ctx, b);
    expect([r.trap, r.treat]).to.deep.equal([0, 3]);
    expect(checkLayout(r.origin, r.trap, r.treat)).to.equal(true);
    expect(replay(r.origin, r.events, r.plans, r.thresholds, r.hauls).ok).to.equal(true);
    const [oa] = await ctx.sack.historyHandles(a);
    const [ob] = await ctx.sack.historyHandles(b);
    for (let i = 0; i < SLOTS; i++) if (i % 4) expect(ob[i]).to.equal(oa[i]);
  });

  it("v7 symmetric dare: each player meets the hiding places the other sealed; the rival reads what they sealed; both replay FAIR", async function () {
    this.timeout(600_000);
    const a = await newGame(ctx, alice);
    const [houseTrap] = await ctx.sack.recapHandles(a);
    await offer(ctx, alice, a, 2, 3); // alice: Krampus in bob's gift 3, jackpot in gift 4
    const b = await accept(ctx, bob, a, 0, 1); // bob: Krampus in alice's gift 1, jackpot in gift 2
    const [cTrap, cTreat] = await ctx.sack.recapHandles(a);
    expect(cTrap).to.not.equal(houseTrap); // alice's gifts were rewritten at accept
    expect(await dec8(ctx, cTrap, bob)).to.equal(0); // the rival can read what they sealed
    expect(await dec8(ctx, cTreat, bob)).to.equal(1);
    expect(await denied(ctx, cTrap, alice)).to.equal(true); // alice can't, until her own sack is open
    // alice meets bob's layout: jackpot in gift 2 after the sure Krampus in gift 1 (her bell rings)
    await play(ctx, alice, a, true, 2);
    await play(ctx, alice, a, true, 3);
    const [, , , , mine] = await ctx.sack.guestHandles(a);
    expect(await dec8(ctx, mine[0], alice)).to.equal(EV.SLIPPED);
    expect(await dec8(ctx, mine[1], alice)).to.equal(EV.JACKPOT);
    await play(ctx, alice, a, false, 0);
    await play(ctx, alice, a, false, 0);
    await (await ctx.sack.connect(alice).openSack(a)).wait();
    await crown(ctx, a);
    expect(await dec8(ctx, cTrap, alice)).to.equal(0); // her recap: where bob hid Krampus
    await finish(ctx, bob, b, REACH);
    const [, , , result] = await ctx.sack.duelInfo(a);
    const pub = await fhevm.publicDecrypt([result]);
    await (await ctx.sack.settleDuel(a, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait();
    await (await ctx.sack.connect(alice).revealSack(a)).wait();
    await (await ctx.sack.connect(bob).revealSack(b)).wait();
    const ra = await revealed(ctx, a);
    const rb = await revealed(ctx, b);
    expect([ra.trap, ra.treat]).to.deep.equal([0, 1]);
    expect([rb.trap, rb.treat]).to.deep.equal([2, 3]);
    expect(checkLayout(ra.origin, ra.trap, ra.treat)).to.equal(true);
    expect(checkLayout(rb.origin, rb.trap, rb.treat)).to.equal(true);
    expect(replay(ra.origin, ra.events, ra.plans, ra.thresholds, ra.hauls).ok).to.equal(true);
    expect(replay(rb.origin, rb.events, rb.plans, rb.thresholds, rb.hauls).ok).to.equal(true);
    for (let i = 0; i < SLOTS; i++) if (i % 4) expect(ra.origin[i]).to.equal(rb.origin[i]); // same 12 elf gifts
    expect(ra.thresholds).to.deep.equal(rb.thresholds); // same three elves
    // the published outcome matches the two revealed hauls (0 challenger won, 2 rival won, 1/3 a tie on the coin)
    const outcome = Number(Object.values(pub.clearValues)[0]);
    const [hc, hr] = [ra.hauls[0], rb.hauls[0]];
    expect(hc > hr ? [0] : hc < hr ? [2] : [1, 3]).to.include(outcome);
  });

  it("house places, dare and recap stay inside the gas cap (newGame, acceptDuel, openSack)", async function () {
    this.timeout(300_000);
    const a = await newGame(ctx, alice);
    const rcNew = await (await ctx.sack.connect(alice).newGame()).wait();
    const a2 = await ctx.sack.lastGameOf(alice.address);
    const rcOffer = await offer(ctx, alice, a2, 1, 2);
    const rcAccept = await (await acc(ctx, bob, a2)).wait();
    for (const [reach, plan] of REACH) await play(ctx, alice, a, reach, plan);
    const rcOpen = await (await ctx.sack.connect(alice).openSack(a)).wait();
    for (const rc of [rcNew, rcOffer, rcAccept, rcOpen]) expect(rc.gasUsed).to.be.lessThan(15_000_000n);
    console.log(`      gas: newGame ${rcNew.gasUsed}, offerDuel ${rcOffer.gasUsed}, acceptDuel ${rcAccept.gasUsed}, openSack ${rcOpen.gasUsed}`);
  });
});
