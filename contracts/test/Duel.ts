import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, SLOTS } from "../shared/replay";

// Duels: the challenger seals where Krampus and the jackpot hide in the rival's four gifts; the rival
// accepts and plays the same 12 elf gifts and the challenger's other draws against the same 3 elves.
// Neither can decrypt the other's haul; the contract compares them under FHE when both sacks
// are open and makes only the outcome public: 0 challenger won, 2 rival won; equal hauls go to
// Krampus's coin (FHE random bit): 1 tie with the coin to the challenger, 3 tie with the coin to the rival.

const UNIT = 1_000_000n;
const PRIZE = 30n * UNIT;
const [CHALLENGER_WON, TIE_CHALLENGER, RIVAL_WON, TIE_RIVAL] = [0, 1, 2, 3];
const DuelState = { None: 0, Live: 1, Judged: 2, Settled: 3, Void: 4 };
const challengerWins = (o: number) => o === CHALLENGER_WON || o === TIE_CHALLENGER;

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

async function haulOf(ctx: Ctx, who: HardhatEthersSigner, id: bigint) {
  const [h] = await ctx.sack.guestHandles(id);
  return Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, ctx.sackAddr, who));
}

async function balanceOf(ctx: Ctx, who: HardhatEthersSigner) {
  const h = await ctx.token.confidentialBalanceOf(who.address);
  if (/^0x0+$/.test(h)) return 0n;
  return fhevm.userDecryptEuint(FhevmType.euint64, h, ctx.tokenAddr, who);
}

async function newGame(ctx: Ctx, who: HardhatEthersSigner): Promise<bigint> {
  await (await ctx.sack.connect(who).newGame()).wait();
  return ctx.sack.lastGameOf(who.address);
}

/// Seal a dare: the guest of `id` hides Krampus in round `trap` and the jackpot in round `treat` of the rival's copy.
async function offer(ctx: Ctx, who: HardhatEthersSigner, id: bigint, trap = 3, treat = 2) {
  const enc = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).add8(trap).add8(treat).encrypt();
  return (await ctx.sack.connect(who).offerDuel(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
}

/// The challenger seals a dare (if not yet), then `who` accepts it.
async function accept(ctx: Ctx, who: HardhatEthersSigner, challengeId: bigint, trap = 3, treat = 2): Promise<bigint> {
  if (!(await ctx.sack.duelOffered(challengeId))) {
    const [guest] = await ctx.sack.gameInfo(challengeId);
    await offer(ctx, await ethers.getSigner(guest), challengeId, trap, treat);
  }
  await (await acc(ctx, who, challengeId)).wait();
  return ctx.sack.lastGameOf(who.address);
}

async function crown(ctx: Ctx, id: bigint) {
  const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
  const seat = Number(Object.values(pub.clearValues)[0]);
  await (await ctx.sack.crown(id, seat, pub.decryptionProof)).wait();
}

/// Play 4 rounds with a fixed list of moves, open the sack and crown it.
async function finish(ctx: Ctx, who: HardhatEthersSigner, id: bigint, moves: [boolean, number][]) {
  for (const [reach, plan] of moves) await play(ctx, who, id, reach, plan);
  await (await ctx.sack.connect(who).openSack(id)).wait();
  await crown(ctx, id);
}

async function settle(ctx: Ctx, challengeId: bigint) {
  const [, , , result] = await ctx.sack.duelInfo(challengeId);
  const pub = await fhevm.publicDecrypt([result]);
  const outcome = Number(Object.values(pub.clearValues)[0]);
  const rc = await (await ctx.sack.settleDuel(challengeId, outcome, pub.decryptionProof)).wait();
  return { outcome, proof: pub.decryptionProof, rc };
}

/// The clear comparison: a tie can only come out as one of the two coin outcomes.
const expectOutcome = (outcome: number, a: number, b: number) => {
  if (a > b) expect(outcome).to.equal(CHALLENGER_WON);
  else if (a < b) expect(outcome).to.equal(RIVAL_WON);
  else expect([TIE_CHALLENGER, TIE_RIVAL]).to.include(outcome);
};
const STAY: [boolean, number][] = [[false, 4], [false, 4], [false, 4], [false, 4]];
const GREEDY: [boolean, number][] = [[true, 1], [true, 2], [true, 3], [true, 1]];
const CAREFUL: [boolean, number][] = [[true, 2], [true, 3], [false, 4], [false, 4]];

describe("Duels (same sealed sack, encrypted head-to-head)", function () {
  this.timeout(600_000);
  let ctx: Ctx;
  let alice: HardhatEthersSigner, bob: HardhatEthersSigner, carol: HardhatEthersSigner;

  before(async function () {
    if (!fhevm.isMock) this.skip();
    [, alice, bob, carol] = await ethers.getSigners();
  });
  beforeEach(async () => {
    ctx = await deploy();
  });

  it("the rival gets the same 12 elf gifts and elves, fresh ciphertexts for their own 4 gifts, and no access to any of them", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    expect(await ctx.sack.challengeOf(b)).to.equal(a);
    const [ra, state] = await ctx.sack.duelInfo(a);
    expect(ra).to.equal(b);
    expect(state).to.equal(DuelState.Live);
    const [oa] = await ctx.sack.historyHandles(a);
    const [ob] = await ctx.sack.historyHandles(b);
    for (let i = 0; i < SLOTS; i++) {
      if (i % 4 === 0) expect(ob[i]).to.not.equal(oa[i]); // the guest's gifts: rewritten with the sealed hiding places
      else expect(ob[i]).to.equal(oa[i]); // the elves' gifts: the same ciphertexts, not copies of clear values
    }
    const [ta] = await ctx.sack.seatHandles(a);
    const [tb] = await ctx.sack.seatHandles(b);
    expect([...tb]).to.deep.equal([...ta]);
    for (const who of [alice, bob]) {
      let denied = false;
      try { await fhevm.userDecryptEuint(FhevmType.euint8, oa[0], ctx.sackAddr, who); } catch { denied = true; }
      expect(denied).to.equal(true);
    }
  });

  it("neither duellist can decrypt the other's haul", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await play(ctx, alice, a, true, 1);
    await play(ctx, bob, b, true, 1);
    const [ha] = await ctx.sack.guestHandles(a);
    const [hb] = await ctx.sack.guestHandles(b);
    for (const [who, h] of [[bob, ha], [alice, hb]] as const) {
      let denied = false;
      try { await fhevm.userDecryptEuint(FhevmType.euint8, h, ctx.sackAddr, who); } catch { denied = true; }
      expect(denied).to.equal(true);
    }
  });

  it("is judged when the second sack opens, reveals only the outcome, and pays the winner", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, GREEDY);
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Live); // bob is still in the sack
    await finish(ctx, bob, b, CAREFUL);
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Judged);
    const [hA, hB] = [await haulOf(ctx, alice, a), await haulOf(ctx, bob, b)];
    const [balA, balB] = [await balanceOf(ctx, alice), await balanceOf(ctx, bob)];
    const { outcome } = await settle(ctx, a);
    expectOutcome(outcome, hA, hB);
    const [, state, out] = await ctx.sack.duelInfo(a);
    expect(state).to.equal(DuelState.Settled);
    expect(out).to.equal(outcome);
    const [dA, dB] = [(await balanceOf(ctx, alice)) - balA, (await balanceOf(ctx, bob)) - balB];
    expect(dA).to.equal(challengerWins(outcome) ? PRIZE : 0n);
    expect(dB).to.equal(challengerWins(outcome) ? 0n : PRIZE);
    expect(await ctx.sack.duelWins(alice.address)).to.equal(challengerWins(outcome) ? 1n : 0n);
    expect(await ctx.sack.duelWins(bob.address)).to.equal(challengerWins(outcome) ? 0n : 1n);
  });

  it("a duelled sack pays nothing at open on either side (both are paid only through the duel prize)", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    for (const [who, id] of [[alice, a], [bob, b]] as const) {
      for (const [reach, plan] of CAREFUL) await play(ctx, who, id, reach, plan);
      const before = await balanceOf(ctx, who);
      const rc = await (await ctx.sack.connect(who).openSack(id)).wait();
      const ev = rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "SackOpened");
      const delta = (await balanceOf(ctx, who)) - before;
      expect(ev.args.paid).to.equal(false);
      expect(delta).to.equal(0n);
    }
  });

  it("works when the rival finishes first; a sealed dare waits for its rival before the challenger can play", async () => {
    // rival finishes first
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, bob, b, GREEDY);
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Live);
    await finish(ctx, alice, a, CAREFUL);
    const r1 = await settle(ctx, a);
    expectOutcome(r1.outcome, await haulOf(ctx, alice, a), await haulOf(ctx, bob, b));
    // v7: the challenger seals the dare and waits; the rival seals the challenger's hiding places at accept
    const c = await newGame(ctx, alice);
    await offer(ctx, alice, c);
    await expect(play(ctx, alice, c, true, 1)).to.be.revertedWithCustomError(ctx.sack, "WaitingForRival");
    const d = await accept(ctx, carol, c);
    await finish(ctx, alice, c, CAREFUL);
    await finish(ctx, carol, d, GREEDY);
    expect((await ctx.sack.duelInfo(c))[1]).to.equal(DuelState.Judged);
    const r2 = await settle(ctx, c);
    expectOutcome(r2.outcome, await haulOf(ctx, alice, c), await haulOf(ctx, carol, d));
  });

  it("a tie goes to Krampus's coin: both stay by the fire all night (haul 4 each), the coin's winner gets the prize", async () => {
    const seen = new Set<number>();
    for (let i = 0; i < 6 && seen.size < 2; i++) {
      // v7 pays at most 5 duel prizes per address per day: start a new day before the 5th tie
      if (i === 4) { await ethers.provider.send("evm_increaseTime", [86_400]); await ethers.provider.send("evm_mine", []); }
      const a = await newGame(ctx, alice);
      const b = await accept(ctx, bob, a);
      await finish(ctx, alice, a, STAY);
      await finish(ctx, bob, b, STAY);
      const [balA, balB] = [await balanceOf(ctx, alice), await balanceOf(ctx, bob)];
      const { outcome, rc } = await settle(ctx, a);
      expect([TIE_CHALLENGER, TIE_RIVAL]).to.include(outcome);
      seen.add(outcome);
      const aWon = outcome === TIE_CHALLENGER;
      expect((await balanceOf(ctx, alice)) - balA).to.equal(aWon ? PRIZE : 0n);
      expect((await balanceOf(ctx, bob)) - balB).to.equal(aWon ? 0n : PRIZE);
      const ev = rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "DuelSettled");
      expect(ev.args.winner).to.equal(aWon ? alice.address : bob.address);
    }
    expect(seen.size).to.equal(2); // the coin is random: both sides came up within 6 ties (fails with p = 1/32)
  });

  it("offer guards: only the guest offers; no offer of a rival's game or a revealed sack; no accept without an offer", async () => {
    const a = await newGame(ctx, alice);
    await expect(acc(ctx, bob, a)).to.be.revertedWithCustomError(ctx.sack, "NotOffered");
    await expect(offer(ctx, bob, a)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    const enc = await fhevm.createEncryptedInput(ctx.sackAddr, alice.address).add8(1).add8(2).encrypt();
    await expect(ctx.sack.connect(alice).offerDuel(a, enc.handles[0], enc.handles[1], "0x")).to.be.revertedWithCustomError(ctx.sack, "EmptyProof");
    await offer(ctx, alice, a);
    await expect(offer(ctx, alice, a)).to.be.revertedWithCustomError(ctx.sack, "AlreadyOffered"); // sealed once
    const b = await accept(ctx, bob, a);
    await expect(offer(ctx, bob, b)).to.be.revertedWithCustomError(ctx.sack, "DuelTaken");
    const c = await newGame(ctx, alice);
    await finish(ctx, alice, c, STAY);
    await (await ctx.sack.connect(alice).revealSack(c)).wait();
    await expect(offer(ctx, alice, c)).to.be.revertedWithCustomError(ctx.sack, "SackPublic");
  });

  it("an abandoned duel can be voided after the window: no prize when neither side opened, reveals unlocked; a judged duel can't be voided", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, CAREFUL); // bob never plays
    await expect(ctx.sack.connect(carol).voidDuel(a)).to.be.revertedWithCustomError(ctx.sack, "TooEarly");
    await expect(ctx.sack.connect(alice).revealSack(a)).to.be.revertedWithCustomError(ctx.sack, "DuelPending");
    await ethers.provider.send("evm_increaseTime", [6 * 3600]);
    await ethers.provider.send("evm_mine", []);
    await (await ctx.sack.connect(carol).voidDuel(a)).wait(); // anyone
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Void);
    await (await ctx.sack.connect(alice).revealSack(a)).wait(); // unlocked
    await finish(ctx, bob, b, CAREFUL); // bob comes back late: nothing is judged, nothing paid
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Void);
    await expect(ctx.sack.settleDuel(a, 0, "0x")).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
    await expect(ctx.sack.voidDuel(a)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
    // judged duels must be settled, not voided
    const c = await newGame(ctx, alice);
    const d = await accept(ctx, bob, c);
    await finish(ctx, alice, c, STAY);
    await finish(ctx, bob, d, GREEDY);
    await ethers.provider.send("evm_increaseTime", [6 * 3600]);
    await ethers.provider.send("evm_mine", []);
    await expect(ctx.sack.voidDuel(c)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
  });

  it("accept guards: no such game, your own sack, one rival per sack, no duel of a rival's game, no duel of a revealed sack", async () => {
    await expect(acc(ctx, bob, 99)).to.be.revertedWithCustomError(ctx.sack, "NoSuchGame");
    const a = await newGame(ctx, alice);
    await expect(acc(ctx, alice, a)).to.be.revertedWithCustomError(ctx.sack, "OwnSack");
    const b = await accept(ctx, bob, a);
    await expect(acc(ctx, carol, a)).to.be.revertedWithCustomError(ctx.sack, "DuelTaken");
    await expect(acc(ctx, carol, b)).to.be.revertedWithCustomError(ctx.sack, "DuelTaken");
    const c = await newGame(ctx, alice);
    await finish(ctx, alice, c, STAY);
    await (await ctx.sack.connect(alice).revealSack(c)).wait(); // nobody accepted: revealing is allowed
    await expect(acc(ctx, bob, c)).to.be.revertedWithCustomError(ctx.sack, "SackPublic");
  });

  it("nothing can be revealed until the duel is settled; then both sides can reveal and replay", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, CAREFUL);
    await expect(ctx.sack.connect(alice).revealSack(a)).to.be.revertedWithCustomError(ctx.sack, "DuelPending");
    await finish(ctx, bob, b, GREEDY);
    await expect(ctx.sack.connect(bob).revealSack(b)).to.be.revertedWithCustomError(ctx.sack, "DuelPending");
    await settle(ctx, a);
    for (const [who, id] of [[alice, a], [bob, b]] as const) {
      await (await ctx.sack.connect(who).revealSack(id)).wait();
      const [o, e, p] = await ctx.sack.historyHandles(id);
      const [th, hl] = await ctx.sack.seatHandles(id);
      const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl];
      const clear: number[] = [];
      for (let i = 0; i < all.length; i += 16) {
        const res = await fhevm.publicDecrypt(all.slice(i, i + 16));
        for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
      }
      const rep = replay(clear.slice(0, SLOTS), clear.slice(SLOTS, 2 * SLOTS), clear.slice(2 * SLOTS, 48), [0, ...clear.slice(48, 51)], clear.slice(51, 55));
      expect(rep.ok).to.equal(true);
    }
  });

  it("settle guards: not before judging, no forged outcome, settled once", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, GREEDY);
    await expect(ctx.sack.settleDuel(a, 0, "0x")).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
    await finish(ctx, bob, b, CAREFUL);
    const [, , , result] = await ctx.sack.duelInfo(a);
    const pub = await fhevm.publicDecrypt([result]);
    const outcome = Number(Object.values(pub.clearValues)[0]);
    const forged = (outcome + 1) % 4;
    await expect(ctx.sack.settleDuel(a, forged, pub.decryptionProof)).to.be.reverted;
    await (await ctx.sack.connect(carol).settleDuel(a, outcome, pub.decryptionProof)).wait(); // anyone can settle
    await expect(ctx.sack.settleDuel(a, outcome, pub.decryptionProof)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
  });

  it("matches the clear comparison over several random duels", async () => {
    const strategies = [GREEDY, CAREFUL, STAY, [[true, 3], [true, 1], [true, 2], [false, 4]] as [boolean, number][]];
    for (let i = 0; i < 4; i++) {
      const a = await newGame(ctx, alice);
      const b = await accept(ctx, bob, a);
      await finish(ctx, alice, a, strategies[i]);
      await finish(ctx, bob, b, strategies[(i + 1) % strategies.length]);
      const { outcome } = await settle(ctx, a);
      expectOutcome(outcome, await haulOf(ctx, alice, a), await haulOf(ctx, bob, b));
    }
  });
});
