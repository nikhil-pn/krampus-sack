import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, SLOTS } from "../shared/replay";

// Duels: a rival accepts your sack and plays the same 16 sealed draws against the same 3 elves.
// Neither can decrypt the other's haul; the contract compares them under FHE when both sacks
// are open and makes only the outcome public (0 challenger won, 1 tie, 2 rival won).

const UNIT = 1_000_000n;
const PRIZE = 10n * UNIT;
const [CHALLENGER_WON, TIE, RIVAL_WON] = [0, 1, 2];
const DuelState = { None: 0, Live: 1, Judged: 2, Settled: 3 };

type Ctx = { sack: any; token: any; sackAddr: string; tokenAddr: string };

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

async function accept(ctx: Ctx, who: HardhatEthersSigner, challengeId: bigint): Promise<bigint> {
  await (await ctx.sack.connect(who).acceptDuel(challengeId)).wait();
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

const expected = (a: number, b: number) => (a > b ? CHALLENGER_WON : a === b ? TIE : RIVAL_WON);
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

  it("the rival gets the exact same sealed draws and elves, and no access to any of them", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    expect(await ctx.sack.challengeOf(b)).to.equal(a);
    const [ra, state] = await ctx.sack.duelInfo(a);
    expect(ra).to.equal(b);
    expect(state).to.equal(DuelState.Live);
    const [oa] = await ctx.sack.historyHandles(a);
    const [ob] = await ctx.sack.historyHandles(b);
    expect([...ob]).to.deep.equal([...oa]); // the same ciphertexts, not copies of clear values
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
    expect(outcome).to.equal(expected(hA, hB));
    const [, state, out] = await ctx.sack.duelInfo(a);
    expect(state).to.equal(DuelState.Settled);
    expect(out).to.equal(outcome);
    const [dA, dB] = [(await balanceOf(ctx, alice)) - balA, (await balanceOf(ctx, bob)) - balB];
    expect(dA).to.equal(outcome === CHALLENGER_WON ? PRIZE : 0n);
    expect(dB).to.equal(outcome === RIVAL_WON ? PRIZE : 0n);
    expect(await ctx.sack.duelWins(alice.address)).to.equal(outcome === CHALLENGER_WON ? 1n : 0n);
    expect(await ctx.sack.duelWins(bob.address)).to.equal(outcome === RIVAL_WON ? 1n : 0n);
  });

  it("works when the rival finishes first, and when the challenger opened before anyone accepted", async () => {
    // rival finishes first
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, bob, b, GREEDY);
    expect((await ctx.sack.duelInfo(a))[1]).to.equal(DuelState.Live);
    await finish(ctx, alice, a, CAREFUL);
    const r1 = await settle(ctx, a);
    expect(r1.outcome).to.equal(expected(await haulOf(ctx, alice, a), await haulOf(ctx, bob, b)));
    // challenger done (even crowned) before the rival accepts
    const c = await newGame(ctx, alice);
    await finish(ctx, alice, c, CAREFUL);
    const d = await accept(ctx, carol, c);
    await finish(ctx, carol, d, GREEDY);
    expect((await ctx.sack.duelInfo(c))[1]).to.equal(DuelState.Judged);
    const r2 = await settle(ctx, c);
    expect(r2.outcome).to.equal(expected(await haulOf(ctx, alice, c), await haulOf(ctx, carol, d)));
  });

  it("a tie pays nobody: both stay by the fire all night (haul 4 each)", async () => {
    const a = await newGame(ctx, alice);
    const b = await accept(ctx, bob, a);
    await finish(ctx, alice, a, STAY);
    await finish(ctx, bob, b, STAY);
    const [balA, balB] = [await balanceOf(ctx, alice), await balanceOf(ctx, bob)];
    const { outcome, rc } = await settle(ctx, a);
    expect(outcome).to.equal(TIE);
    expect(await balanceOf(ctx, alice)).to.equal(balA);
    expect(await balanceOf(ctx, bob)).to.equal(balB);
    const ev = rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "DuelSettled");
    expect(ev.args.winner).to.equal(ethers.ZeroAddress);
  });

  it("accept guards: no such game, your own sack, one rival per sack, no duel of a rival's game, no duel of a revealed sack", async () => {
    await expect(ctx.sack.connect(bob).acceptDuel(99)).to.be.revertedWithCustomError(ctx.sack, "NoSuchGame");
    const a = await newGame(ctx, alice);
    await expect(ctx.sack.connect(alice).acceptDuel(a)).to.be.revertedWithCustomError(ctx.sack, "OwnSack");
    const b = await accept(ctx, bob, a);
    await expect(ctx.sack.connect(carol).acceptDuel(a)).to.be.revertedWithCustomError(ctx.sack, "DuelTaken");
    await expect(ctx.sack.connect(carol).acceptDuel(b)).to.be.revertedWithCustomError(ctx.sack, "DuelTaken");
    const c = await newGame(ctx, alice);
    await finish(ctx, alice, c, STAY);
    await (await ctx.sack.connect(alice).revealSack(c)).wait(); // nobody accepted: revealing is allowed
    await expect(ctx.sack.connect(bob).acceptDuel(c)).to.be.revertedWithCustomError(ctx.sack, "SackPublic");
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
    const forged = (outcome + 1) % 3;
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
      expect(outcome).to.equal(expected(await haulOf(ctx, alice, a), await haulOf(ctx, bob, b)));
    }
  });
});
