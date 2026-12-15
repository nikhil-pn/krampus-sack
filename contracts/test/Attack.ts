// Attack suite for KrampusSack (Hardhat FHEVM mock).
// Tests named "DEFENCE: ..." prove that an attack fails. Tests named "EXPLOIT: ..." pass while
// documenting a weakness that is live in the current code (see final-review/attack-suite.md).
import { expect } from "chai";
import { ethers, fhevm, network } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, EV, SLOTS } from "../shared/replay";

const UNIT = 1_000_000n;
const TX_GAS_CAP = 16_777_216n; // EIP-7825 per-transaction gas cap (Fusaka, live on Sepolia)
const coder = ethers.AbiCoder.defaultAbiCoder();

type Ctx = { sack: any; token: any; sackAddr: string; tokenAddr: string };

async function deploy(treasury = 1_000_000n * UNIT): Promise<Ctx> {
  const token: any = await (await ethers.getContractFactory("TestConfidentialUSD")).deploy();
  const tokenAddr = await token.getAddress();
  const sack: any = await (await ethers.getContractFactory("KrampusSack")).deploy(tokenAddr);
  const sackAddr = await sack.getAddress();
  await (await token.mint(sackAddr, treasury)).wait();
  return { sack, token, sackAddr, tokenAddr };
}

async function enc(ctx: Ctx, who: HardhatEthersSigner, reach: boolean, plan: number) {
  return fhevm.createEncryptedInput(ctx.sackAddr, who.address).addBool(reach).add8(plan).encrypt();
}

async function play(ctx: Ctx, who: HardhatEthersSigner, id: bigint, reach: boolean, plan: number) {
  const e = await enc(ctx, who, reach, plan);
  return (await ctx.sack.connect(who).playRound(id, e.handles[0], e.handles[1], e.inputProof)).wait();
}

async function newGame(ctx: Ctx, who: HardhatEthersSigner): Promise<bigint> {
  await (await ctx.sack.connect(who).newGame()).wait();
  return ctx.sack.lastGameOf(who.address);
}

const dec8 = async (ctx: Ctx, who: HardhatEthersSigner, h: string) =>
  Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, ctx.sackAddr, who));

async function denied(fn: () => Promise<unknown>): Promise<boolean> {
  try { await fn(); return false; } catch { return true; }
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

async function openAndCrown(ctx: Ctx, who: HardhatEthersSigner, id: bigint) {
  const rc = await (await ctx.sack.connect(who).openSack(id)).wait();
  const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
  const seat = Number(Object.values(pub.clearValues)[0]);
  await (await ctx.sack.crown(id, seat, pub.decryptionProof)).wait();
  return { seat, proof: pub.decryptionProof, openRc: rc };
}

function paidFlag(ctx: Ctx, rc: any): boolean {
  const ev = rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "SackOpened");
  return ev.args.paid;
}

// ---- raw storage (the `_games` mapping is private, but storage is public)
// Layout: gameCount=0, _games=1, lastGameOf=2, crowns=3, gamesPlayed=4, paidGamesOn=5 (token is immutable).
// Game struct: slot0 packs guest/status/round/winnerSeat/sackRevealed/startedAt; then
// slots[16] @+1, origin[16] @+17, events[16] @+33, plans[16] @+49, haul[4] @+65, threshold[4] @+69,
// active[4] @+73, bell[4] @+77, whisper @+81, winner @+82.
const gameBase = (id: bigint) => BigInt(ethers.keccak256(coder.encode(["uint256", "uint256"], [id, 1n])));
const sload = (addr: string, slot: bigint) => ethers.provider.getStorage(addr, slot);
const paidSlot = (who: string, day: bigint) =>
  BigInt(ethers.keccak256(coder.encode(["uint256", "bytes32"], [day, ethers.keccak256(coder.encode(["address", "uint256"], [who, 5n]))])));

/// Execution gas, with the calldata part removed (calldata cost depends on how many random ciphertext
/// bytes happen to be zero, which says nothing about the plaintext).
async function execGas(rc: any): Promise<bigint> {
  const tx = await ethers.provider.getTransaction(rc.hash);
  const data = ethers.getBytes(tx!.data);
  let cd = 0n;
  for (const b of data) cd += b === 0 ? 4n : 16n;
  return rc.gasUsed - 21_000n - cd;
}

describe("Attack suite", function () {
  let ctx: Ctx;
  let alice: HardhatEthersSigner, bob: HardhatEthersSigner;

  before(async function () {
    if (!fhevm.isMock) this.skip();
    [, alice, bob] = await ethers.getSigners();
  });
  beforeEach(async () => {
    ctx = await deploy();
  });

  // ================================================================ ACL / confidentiality

  it("DEFENCE: raw storage only holds handles; before revealSack nothing but the winner is publicly decryptable", async function () {
    this.timeout(300_000);
    const id = await newGame(ctx, alice);
    const base = gameBase(id);
    // sanity: our storage layout is right (slot0 holds the guest; origin[0] matches the view)
    expect(ethers.getAddress("0x" + (await sload(ctx.sackAddr, base)).slice(-40))).to.equal(alice.address);
    const [origin0] = await ctx.sack.historyHandles(id);
    expect(await sload(ctx.sackAddr, base + 17n)).to.equal(origin0[0]);

    for (let r = 0; r < 4; r++) await play(ctx, alice, id, r < 3, 1 + (r % 3));
    await (await ctx.sack.connect(alice).openSack(id)).wait();

    const [o, e, p] = await ctx.sack.historyHandles(id);
    const [th, hl] = await ctx.sack.seatHandles(id);
    const [, , , whisper] = await ctx.sack.guestHandles(id);
    const live: string[] = [];
    for (let i = 1n; i <= 16n; i++) live.push(await sload(ctx.sackAddr, base + i)); // live sack after re-plants
    const flags: string[] = [];
    for (let i = 73n; i <= 80n; i++) flags.push(await sload(ctx.sackAddr, base + i)); // active[4], bell[4]
    const secret = [...o, ...e, ...p, th[1], th[2], th[3], ...hl, whisper, ...live, ...flags];
    for (const h of secret) expect(await denied(() => fhevm.publicDecrypt([h])), `public decrypt of ${h}`).to.equal(true);

    // positive control: the winner IS public
    const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
    expect(Number(Object.values(pub.clearValues)[0])).to.be.within(0, 3);
  });

  it("DEFENCE: the guest cannot user-decrypt the sack, elf hauls/thresholds/moves; a stranger cannot read the guest's values", async function () {
    this.timeout(300_000);
    const id = await newGame(ctx, alice);
    for (let r = 0; r < 2; r++) await play(ctx, alice, id, true, 2);
    const base = gameBase(id);
    const [o, e, p] = await ctx.sack.historyHandles(id);
    const [th, hl] = await ctx.sack.seatHandles(id);
    const nextGuestSlot = await sload(ctx.sackAddr, base + 1n + 8n); // slot 8 = guest's round-3 draw
    // guest: no access to the sack, the elves' hauls / thresholds / events / plans
    const notForGuest = [nextGuestSlot, o[8], o[9], hl[1], hl[2], hl[3], th[1], th[2], th[3], e[1], e[5], p[1], p[6]];
    for (const h of notForGuest) expect(await denied(() => dec8(ctx, alice, h)), `guest decrypt ${h}`).to.equal(true);
    // stranger: no access to anything of the guest's
    const [haulH, bellH, activeH, whisperH, mine] = await ctx.sack.guestHandles(id);
    for (const h of [haulH, whisperH, mine[0], mine[1], p[0], p[4]]) expect(await denied(() => dec8(ctx, bob, h)), `bob decrypt ${h}`).to.equal(true);
    for (const h of [bellH, activeH]) expect(await denied(() => fhevm.userDecryptEbool(h, ctx.sackAddr, bob))).to.equal(true);
    // positive control: the guest reads her own values
    expect(await dec8(ctx, alice, haulH)).to.be.within(0, 30);
    expect(await dec8(ctx, alice, whisperH)).to.be.within(1, 3);
  });

  it("DEFENCE: empty-proof injection of contract-owned handles (sack slot, elf threshold, elf haul, another guest's plan) reverts", async function () {
    this.timeout(300_000);
    const id = await newGame(ctx, alice);
    await play(ctx, alice, id, true, 2);
    const base = gameBase(id);
    const [, , activeH] = await ctx.sack.guestHandles(id); // an ebool alice IS allowed on
    const [th, hl] = await ctx.sack.seatHandles(id);
    const nextSlot = await sload(ctx.sackAddr, base + 1n + 4n); // guest's round-2 draw, an euint8 the sack holds
    // Using the sack's own secrets as a "move" would leak them back through FHE.allow(plan, guest).
    // An empty proof is refused outright (EmptyProof); a real proof that doesn't contain the handle fails verification.
    const own = await enc(ctx, alice, true, 1);
    for (const h of [nextSlot, th[1], hl[2]]) {
      await expect(ctx.sack.connect(alice).playRound(id, activeH, h, "0x")).to.be.revertedWithCustomError(ctx.sack, "EmptyProof");
      await expect(ctx.sack.connect(alice).playRound(id, own.handles[0], h, own.inputProof)).to.be.reverted;
    }
    // the sack persistently holds alice's raw plan input (allowThis in _seat): bob still cannot reuse it
    const [, , p] = await ctx.sack.historyHandles(id);
    const bobGame = await newGame(ctx, bob);
    const [, , bobActive] = await ctx.sack.guestHandles(bobGame);
    await expect(ctx.sack.connect(bob).playRound(bobGame, bobActive, p[0], "0x")).to.be.revertedWithCustomError(ctx.sack, "EmptyProof");
    const bobOwn = await enc(ctx, bob, true, 1);
    await expect(ctx.sack.connect(bob).playRound(bobGame, bobOwn.handles[0], p[0], bobOwn.inputProof)).to.be.reverted;
    // ...nor replay alice's handles together with alice's proof (the input proof is bound to the user)
    const a = await enc(ctx, alice, true, 1);
    await expect(ctx.sack.connect(bob).playRound(bobGame, a.handles[0], a.handles[1], a.inputProof)).to.be.reverted;
  });

  it("DEFENCE: type confusion through the empty-proof path (an euint8 handle passed as the ebool reach) reverts", async function () {
    const id = await newGame(ctx, alice);
    await play(ctx, alice, id, true, 1);
    const [haulH] = await ctx.sack.guestHandles(id); // euint8 the guest is allowed on
    await expect(ctx.sack.connect(alice).playRound(id, haulH, haulH, "0x")).to.be.reverted; // IncompatibleTypes in FHEVMExecutor
  });

  it("DEFENCE (fixed in v4): a move can't go in the clear as the public `true`/`0` handle; EXPLOIT (Info): a proven ciphertext can be reused across rounds", async function () {
    this.timeout(300_000);
    const id = await newGame(ctx, alice);
    // before round 1, guestHandles() returns the shared trivial encryptions FHE.asEbool(true) / FHE.asEuint8(0)
    const [zeroH, , yesH] = await ctx.sack.guestHandles(id);
    const other = await newGame(ctx, bob);
    const [bobZero, , bobYes] = await ctx.sack.guestHandles(other);
    expect([zeroH, yesH]).to.deep.equal([bobZero, bobYes]); // deterministic handles: identical in every game
    // v3 accepted "reach" sent as the public constant handle with no proof, so anyone reading calldata
    // saw reachIn == handle(asEbool(true)). v4 refuses a move without an input proof.
    await expect(ctx.sack.connect(alice).playRound(id, yesH, zeroH, "0x")).to.be.revertedWithCustomError(ctx.sack, "EmptyProof");
    const first = await enc(ctx, alice, true, 1);
    await (await ctx.sack.connect(alice).playRound(id, first.handles[0], first.handles[1], first.inputProof)).wait();
    // one ciphertext reused in round 2, round 3 and in a second game: all accepted on-chain.
    // Equal handles in calldata tell an observer "same move as before" (the web client avoids this,
    // but nothing on-chain enforces "each handle used at most once").
    const e = await enc(ctx, alice, false, 3);
    await (await ctx.sack.connect(alice).playRound(id, e.handles[0], e.handles[1], e.inputProof)).wait();
    await (await ctx.sack.connect(alice).playRound(id, e.handles[0], e.handles[1], e.inputProof)).wait();
    const id2 = await newGame(ctx, alice);
    await (await ctx.sack.connect(alice).playRound(id2, e.handles[0], e.handles[1], e.inputProof)).wait();
    expect((await ctx.sack.gameInfo(id)).round).to.equal(3n);
    expect((await ctx.sack.gameInfo(id2)).round).to.equal(1n);
  });

  // ================================================================ state machine / proof binding

  it("DEFENCE: out-of-order calls revert (ghost game, crown before open, open twice, play after open, seat 4, stranger reveal, double reveal)", async function () {
    this.timeout(300_000);
    const e = await enc(ctx, alice, true, 1);
    await expect(ctx.sack.connect(alice).playRound(999n, e.handles[0], e.handles[1], e.inputProof)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    await expect(ctx.sack.connect(alice).openSack(0n)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    const id = await newGame(ctx, alice);
    await expect(ctx.sack.crown(id, 0, "0x")).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
    for (let r = 0; r < 4; r++) await play(ctx, alice, id, false, 4);
    await (await ctx.sack.connect(alice).openSack(id)).wait();
    await expect(ctx.sack.connect(alice).openSack(id)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus"); // no double payout
    const e2 = await enc(ctx, alice, true, 1);
    await expect(ctx.sack.connect(alice).playRound(id, e2.handles[0], e2.handles[1], e2.inputProof)).to.be.revertedWithCustomError(ctx.sack, "WrongStatus");
    const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
    await expect(ctx.sack.crown(id, 4, pub.decryptionProof)).to.be.revertedWithCustomError(ctx.sack, "BadSeat");
    await (await ctx.sack.crown(id, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait();
    await expect(ctx.sack.connect(bob).revealSack(id)).to.be.revertedWithCustomError(ctx.sack, "NotYourGame");
    const r1 = await (await ctx.sack.connect(alice).revealSack(id)).wait();
    const r2 = await (await ctx.sack.connect(alice).revealSack(id)).wait();
    expect(r1.logs.length).to.be.greaterThan(0);
    expect(r2.logs.length).to.equal(0); // second reveal is a no-op
  });

  it("DEFENCE: a KMS proof is bound to its game's winner handle: game A's proof cannot crown game B", async function () {
    this.timeout(300_000);
    const a = await newGame(ctx, alice);
    const b = await newGame(ctx, alice);
    for (let r = 0; r < 4; r++) { await play(ctx, alice, a, false, 4); await play(ctx, alice, b, false, 4); }
    await (await ctx.sack.connect(alice).openSack(a)).wait();
    await (await ctx.sack.connect(alice).openSack(b)).wait();
    const pa = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(a)]);
    const seatA = Number(Object.values(pa.clearValues)[0]);
    for (let s = 0; s < 4; s++) await expect(ctx.sack.crown(b, s, pa.decryptionProof)).to.be.reverted; // InvalidKMSSignatures
    await (await ctx.sack.crown(a, seatA, pa.decryptionProof)).wait();
    expect((await ctx.sack.gameInfo(b)).status).to.equal(2n); // B is still waiting for its own proof
  });

  // ================================================================ payout / economics

  it("DEFENCE: hauls cannot wrap euint8 and the payout cannot overflow euint64 (max haul 60, max payout 180 cUSDT)", () => {
    const allJackpot = Array(SLOTS).fill(15);
    const r = replay(allJackpot, Array(SLOTS).fill(EV.JACKPOT), Array(SLOTS).fill(4));
    expect(r.ok).to.equal(true);
    expect(Math.max(...r.hauls)).to.equal(60); // 4 draws x 15; Krampus and stays only lower it
    expect(60).to.be.lessThan(256);
    expect(60n * 3n * UNIT).to.be.lessThan(2n ** 64n);
  });

  it("EXPLOIT (Low): the 10-paid-games cap is per address (a fresh burner is paid); DEFENCE (fixed in v4): banking a finished game until the next day no longer dodges the cap, and since v6 the paid slot is fixed at fill", async function () {
    this.timeout(600_000);
    // alice has already used her 10 paid games today (written straight into storage to save 10 games)
    const day = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 1) / 86_400n;
    await network.provider.send("hardhat_setStorageAt", [ctx.sackAddr, ethers.toBeHex(paidSlot(alice.address, day)), ethers.toBeHex(10n, 32)]);
    expect(await ctx.sack.paidGamesOn(alice.address, day)).to.equal(10n); // slot sanity check
    // v6 decides `paid` when the sack is filled: alice's next two sacks are unpaid from the start
    const g1 = await newGame(ctx, alice);
    const g2 = await newGame(ctx, alice);
    const gb = await newGame(ctx, bob); // bob: a second address of the same human
    expect((await ctx.sack.gameFlags(g1)).paid).to.equal(false);
    for (let r = 0; r < 4; r++) { await play(ctx, alice, g1, false, 4); await play(ctx, alice, g2, false, 4); await play(ctx, bob, gb, false, 4); }
    expect(paidFlag(ctx, await (await ctx.sack.connect(alice).openSack(g1)).wait())).to.equal(false);
    // sybil: the same human with a fresh burner is paid at once
    expect(paidFlag(ctx, await (await ctx.sack.connect(bob).openSack(gb)).wait())).to.equal(true);
    // banking: g2 sat finished-but-unopened (the guest already knows its haul). In v3 it paid a day later;
    // since v4 it counts against the day it was filled, and since v6 that is fixed at fill time.
    const [haulH] = await ctx.sack.guestHandles(g2);
    expect(await dec8(ctx, alice, haulH)).to.equal(4); // guest sees the haul before deciding to open
    await network.provider.send("evm_increaseTime", [86_400]);
    expect(paidFlag(ctx, await (await ctx.sack.connect(alice).openSack(g2)).wait())).to.equal(false);
  });

  it("EXPLOIT (Info): an under-funded treasury pays an encrypted 0, yet SackOpened says paid=true and a daily slot is spent", async function () {
    this.timeout(300_000);
    ctx = await deploy(1n * UNIT); // treasury holds 1 cUSDT
    const id = await newGame(ctx, alice);
    for (let r = 0; r < 4; r++) await play(ctx, alice, id, false, 4); // haul 4 -> owed 4 or 12 cUSDT
    const rc = await (await ctx.sack.connect(alice).openSack(id)).wait();
    expect(paidFlag(ctx, rc)).to.equal(true);
    const day = BigInt((await ethers.provider.getBlock(rc.blockNumber))!.timestamp) / 86_400n;
    expect(await ctx.sack.paidGamesOn(alice.address, day)).to.equal(1n);
    const balH = await ctx.token.confidentialBalanceOf(alice.address);
    const bal = /^0x0+$/.test(balH) ? 0n : await fhevm.userDecryptEuint(FhevmType.euint64, balH, ctx.tokenAddr, alice);
    expect(bal).to.equal(0n); // nothing arrived, silently
  });

  // ================================================================ side channels / DoS

  it("DEFENCE: no gas side channel: reach vs stay and different bell plans cost exactly the same execution gas", async function () {
    this.timeout(300_000);
    const a = await newGame(ctx, alice);
    const b = await newGame(ctx, alice);
    const c = await newGame(ctx, alice);
    const r0 = [await play(ctx, alice, a, true, 1), await play(ctx, alice, b, false, 3), await play(ctx, alice, c, true, 0)];
    const r1 = [await play(ctx, alice, a, false, 2), await play(ctx, alice, b, true, 1), await play(ctx, alice, c, true, 255)];
    for (const set of [r0, r1]) {
      const g = await Promise.all(set.map(execGas));
      expect(g[1], "reach vs stay").to.equal(g[0]);
      expect(g[2], "plan 0/255 vs 1..3").to.equal(g[0]);
    }
  });

  it("DEFENCE: every transaction fits under the EIP-7825 per-tx gas cap (16,777,216)", async function () {
    this.timeout(300_000);
    const gas: Record<string, bigint> = {};
    const nrc = await (await ctx.sack.connect(alice).newGame()).wait();
    gas.newGame = nrc.gasUsed;
    const id = await ctx.sack.lastGameOf(alice.address);
    for (let r = 0; r < 4; r++) gas[`round${r + 1}`] = (await play(ctx, alice, id, true, 1 + (r % 3))).gasUsed;
    const orc = await (await ctx.sack.connect(alice).openSack(id)).wait();
    gas.openSack = orc.gasUsed;
    const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
    gas.crown = (await (await ctx.sack.crown(id, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait()).gasUsed;
    gas.revealSack = (await (await ctx.sack.connect(alice).revealSack(id)).wait()).gasUsed;
    console.log("      gas:", Object.entries(gas).map(([k, v]) => `${k} ${(Number(v) / 1e6).toFixed(2)}M`).join(", "));
    for (const [k, v] of Object.entries(gas)) expect(v, k).to.be.lessThan(TX_GAS_CAP);
    // The mock charges FHE ops less than Sepolia does (real receipts run 2.4-4.2x higher), so this only guards the
    // plain-EVM part. The real check is on chain: Sepolia receipts in deployments-public/sepolia-v7-*.txt and the
    // README gas table (v7: newGame up to 10.67M, the heaviest call on Sepolia at 64% of the cap; a round about
    // 10.06M). In the mock a round is the heaviest call, so it must also leave real headroom here.
    expect(gas.round1 * 3n, "round x3 headroom").to.be.lessThan(TX_GAS_CAP);
  });

  // ================================================================ replay / verify page

  it("DEFENCE: the replay rejects forged histories (fake jackpot, un-planned re-plant, forged elf threshold, missing relayer values)", () => {
    const calm = Array(SLOTS).fill(6);
    const allSmall = Array(SLOTS).fill(EV.SMALL);
    const rulePlans = Array(SLOTS).fill(4).map((v, i) => (i % 4 === 0 ? v : 4 - (i % 4)));
    const th = [0, 99, 99, 99];
    expect(replay(calm, allSmall, rulePlans, th, [8, 8, 8, 8]).ok).to.equal(true); // honest baseline
    // 1. the guest claims a jackpot on a small-gift draw (and the matching haul)
    const ev1 = allSmall.slice(); ev1[0] = EV.JACKPOT;
    expect(replay(calm, ev1, rulePlans, th, [21, 8, 8, 8]).ok).to.equal(false);
    // 2. Krampus "appears" in elf 1's slot without anyone ringing a bell
    const ev2 = allSmall.slice(); ev2[5] = EV.KRAMPUS_SLIPPED;
    expect(replay(calm, ev2, rulePlans, th, [8, 6, 8, 8]).ok).to.equal(false);
    // 3. a forged elf threshold (elf 1 "should" have stayed at 4) contradicts the recorded reaches. Under the v6
    //    rules that is enough; under v7 an elf behind the leader keeps reaching, so the forgery needs a table
    //    where elf 1 leads: the guest stays by the fire all night and elf 1 "reached" past its threshold of 4.
    expect(replay(calm, allSmall, rulePlans, [0, 4, 99, 99], [8, 8, 8, 8], { chase: false }).ok).to.equal(false);
    const guestStays = allSmall.map((e, i) => (i % 4 === 0 ? EV.STAYED : e));
    expect(replay(calm, guestStays, rulePlans, [0, 4, 99, 99]).mismatches).to.deep.equal([9, 13]);
    // 4. the relayer drops values: NaN everywhere must never read as fair
    const nan = Array(SLOTS).fill(NaN);
    expect(replay(nan, nan, nan, [0, NaN, NaN, NaN], [NaN, NaN, NaN, NaN]).ok).to.equal(false);
    const gap = allSmall.slice(); gap[7] = Number(undefined);
    expect(replay(calm, gap, rulePlans, th, [8, 8, 8, 8]).ok).to.equal(false);
  });

  it("EXPLOIT (Info): replay alone accepts any self-consistent history, so the verdict is only as good as the decryption source", () => {
    // A forged-but-consistent history (all coal, everyone tied at 0) replays as "ok" with winner 0.
    // The verify page is safe only because the Zama SDK checks the KMS EIP-712 signatures, against KMS
    // signers read through the site's own RPC, inside code served by the site itself.
    const coal = Array(SLOTS).fill(5); // r = 5: coal, and never below the Krampus line (2 + round <= 5)
    // everyone tied at 0: the elves' target is elf 3 (ties go to the later seat), so elf 1 aims d=2, elf 2 d=1, elf 3 plan 4
    const rulePlans = Array(SLOTS).fill(4).map((v, i) => (i % 4 === 0 || i % 4 === 3 ? v : 3 - (i % 4)));
    const r = replay(coal, Array(SLOTS).fill(EV.COAL), rulePlans, [0, 6, 6, 6], [0, 0, 0, 0]);
    expect(r.ok).to.equal(true);
    expect(r.winner).to.equal(0);
  });

  it("DEFENCE: contract and replay agree on raw-call edge cases (guest plans 0/4/255, stay-then-reach, reach-after-Krampus)", async function () {
    this.timeout(600_000);
    const scripts: [boolean, number][][] = [
      [[true, 255], [true, 0], [false, 4], [true, 3]],
      [[true, 4], [true, 1], [true, 200], [true, 2]],
    ];
    for (const moves of scripts) {
      const id = await newGame(ctx, alice);
      for (const [reach, plan] of moves) await play(ctx, alice, id, reach, plan);
      const { seat } = await openAndCrown(ctx, alice, id);
      await (await ctx.sack.connect(alice).revealSack(id)).wait();
      const [o, e, p] = await ctx.sack.historyHandles(id);
      const [th, hl] = await ctx.sack.seatHandles(id);
      const clear = await publicClear([...o, ...e, ...p, th[1], th[2], th[3], ...hl]);
      const rep = replay(clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48), [0, ...clear.slice(48, 51)], clear.slice(51, 55));
      expect(rep.ok, JSON.stringify({ mm: rep.mismatches, hm: rep.haulMismatches, pm: rep.planMismatches })).to.equal(true);
      expect(rep.winner).to.equal(seat);
      expect(clear.slice(32, 48).filter((_, i) => i % 4 === 0)).to.deep.equal(moves.map((m) => m[1])); // guest plans stored raw
    }
  });
});
