// v6 fixes for the four weaknesses an independent judge confirmed on v5 (probes J1–J4).
// Each test replays the judge's exploit against v6 and asserts it no longer pays.
import { expect } from "chai";
import { ethers, fhevm, network } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

const UNIT = 1_000_000n;
type Ctx = { sack: any; token: any; sackAddr: string; tokenAddr: string };

async function deploy(treasury = 1_000_000n * UNIT): Promise<Ctx> {
  const token: any = await (await ethers.getContractFactory("TestConfidentialUSD")).deploy();
  const tokenAddr = await token.getAddress();
  const sack: any = await (await ethers.getContractFactory("KrampusSack")).deploy(tokenAddr);
  const sackAddr = await sack.getAddress();
  await (await token.mint(sackAddr, treasury)).wait();
  return { sack, token, sackAddr, tokenAddr };
}
async function play(ctx: Ctx, who: HardhatEthersSigner, id: bigint, reach: boolean, plan: number) {
  const e = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).addBool(reach).add8(plan).encrypt();
  return (await ctx.sack.connect(who).playRound(id, e.handles[0], e.handles[1], e.inputProof)).wait();
}
async function newGame(ctx: Ctx, who: HardhatEthersSigner): Promise<bigint> {
  await (await ctx.sack.connect(who).newGame()).wait();
  return ctx.sack.lastGameOf(who.address);
}
async function offer(ctx: Ctx, who: HardhatEthersSigner, id: bigint, trap = 3, treat = 2) {
  const enc = await fhevm.createEncryptedInput(ctx.sackAddr, who.address).add8(trap).add8(treat).encrypt();
  return ctx.sack.connect(who).offerDuel(id, enc.handles[0], enc.handles[1], enc.inputProof);
}
const dec64 = async (ctx: Ctx, who: HardhatEthersSigner) => {
  const h = await ctx.token.confidentialBalanceOf(who.address);
  return h === ethers.ZeroHash ? 0n : fhevm.userDecryptEuint(FhevmType.euint64, h, ctx.tokenAddr, who);
};
async function crown(ctx: Ctx, id: bigint) {
  const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
  await (await ctx.sack.crown(id, Number(Object.values(pub.clearValues)[0]), pub.decryptionProof)).wait();
}
function opened(ctx: Ctx, rc: any): boolean {
  const ev = rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l); } catch { return null; } }).find((x: any) => x?.name === "SackOpened");
  return ev.args.paid;
}
const stay4 = async (ctx: Ctx, who: HardhatEthersSigner, id: bigint) => { for (let r = 0; r < 4; r++) await play(ctx, who, id, false, 0); };
const skipHour = async () => { await network.provider.send("evm_increaseTime", [3601]); await network.provider.send("evm_mine", []); };

describe("v6 fixes (independent judge probes J1–J4)", function () {
  this.timeout(900_000);
  let ctx: Ctx;
  let alice: HardhatEthersSigner, bob: HardhatEthersSigner, carol: HardhatEthersSigner;
  before(async function () {
    if (!fhevm.isMock) this.skip();
    [, alice, bob, carol] = await ethers.getSigners();
  });
  beforeEach(async () => { ctx = await deploy(); });

  it("FIXED J1: a duelled sack pays only through the duel, so a sybil rival who plays first previews nothing worth money", async () => {
    const a = await newGame(ctx, alice);
    expect((await ctx.sack.gameFlags(a)).paid).to.equal(true); // took a paid slot when filled
    await (await offer(ctx, alice, a)).wait();
    await (await ctx.sack.connect(bob).acceptDuel(a)).wait();
    const b = await ctx.sack.lastGameOf(bob.address);
    expect((await ctx.sack.gameFlags(b)).paid).to.equal(false); // a rival's game is never paid
    for (const m of [[true, 1], [true, 2], [true, 3], [true, 1]] as [boolean, number][]) await play(ctx, bob, b, ...m);
    await stay4(ctx, alice, a);
    const before = await dec64(ctx, alice);
    expect(opened(ctx, await (await ctx.sack.connect(alice).openSack(a)).wait())).to.equal(false); // v5: true
    expect(await dec64(ctx, alice)).to.equal(before);
  });

  it("a challenger who opens before anyone accepts is still paid (no partner existed while they played)", async () => {
    const a = await newGame(ctx, alice);
    await (await offer(ctx, alice, a)).wait();
    await stay4(ctx, alice, a);
    expect(opened(ctx, await (await ctx.sack.connect(alice).openSack(a)).wait())).to.equal(true);
    expect(await dec64(ctx, alice)).to.be.greaterThan(0n);
  });

  it("FIXED J2: after a void, revealing taints the unfinished partner: its crown doesn't count and it is unpaid; the side that opened wins by forfeit", async () => {
    const a = await newGame(ctx, alice);
    await (await offer(ctx, alice, a)).wait();
    await (await ctx.sack.connect(bob).acceptDuel(a)).wait();
    const b = await ctx.sack.lastGameOf(bob.address);
    await stay4(ctx, bob, b);
    await (await ctx.sack.connect(bob).openSack(b)).wait();
    await crown(ctx, b);
    await skipHour();
    const bobBefore = await dec64(ctx, bob);
    const rc = await (await ctx.sack.connect(carol).voidDuel(a)).wait(); // anyone can void
    expect(rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l)?.name; } catch { return null; } })).to.include("DuelForfeited");
    expect(await dec64(ctx, bob)).to.equal(bobBefore + 30n * UNIT); // bob finished, alice walked away
    expect(await ctx.sack.duelWins(bob.address)).to.equal(1n);
    await (await ctx.sack.connect(bob).revealSack(b)).wait(); // publishes the shared elf gifts while alice is at round 0
    expect((await ctx.sack.gameFlags(a)).tainted).to.equal(true);
    await stay4(ctx, alice, a);
    expect(opened(ctx, await (await ctx.sack.connect(alice).openSack(a)).wait())).to.equal(false); // v5: paid=true, 93 cUSDT
    const crownsBefore = await ctx.sack.crowns(alice.address);
    await crown(ctx, a);
    expect(await ctx.sack.crowns(alice.address)).to.equal(crownsBefore); // a tainted crown never reaches the Hall
  });

  it("FIXED J3: the daily paid slot is taken at fill, so opening the best hauls first gains nothing", async () => {
    const ids: bigint[] = [];
    for (let i = 0; i < 12; i++) ids.push(await newGame(ctx, alice));
    const flags = await Promise.all(ids.map((id) => ctx.sack.gameFlags(id)));
    expect(flags.map((f: any) => f.paid)).to.deep.equal([...Array(10).fill(true), false, false]); // fill order, not open order
    // play the two unpaid ones and open them first: still unpaid, and no slot is taken from the ten
    for (const id of ids.slice(10)) { await stay4(ctx, alice, id); expect(opened(ctx, await (await ctx.sack.connect(alice).openSack(id)).wait())).to.equal(false); }
    await stay4(ctx, alice, ids[0]);
    expect(opened(ctx, await (await ctx.sack.connect(alice).openSack(ids[0])).wait())).to.equal(true);
  });

  it("FIXED J4: a dare is sealed before round 1 (no offering a sack you already know is good); a rage-quitting rival hands the prize to the challenger", async () => {
    const a = await newGame(ctx, alice);
    await play(ctx, alice, a, false, 0);
    await expect(offer(ctx, alice, a)).to.be.revertedWithCustomError(ctx.sack, "TooLate"); // v5: allowed after the crown
    const c = await newGame(ctx, carol);
    await (await offer(ctx, carol, c)).wait();
    await stay4(ctx, carol, c);
    await (await ctx.sack.connect(carol).openSack(c)).wait();
    await (await ctx.sack.connect(bob).acceptDuel(c)).wait();
    const b = await ctx.sack.lastGameOf(bob.address);
    for (const m of [[true, 1], [true, 2], [true, 3], [true, 1]] as [boolean, number][]) await play(ctx, bob, b, ...m);
    // bob reads his haul, fears a loss and never opens
    await expect(ctx.sack.connect(bob).voidDuel(c)).to.be.revertedWithCustomError(ctx.sack, "TooEarly");
    await skipHour();
    const before = await dec64(ctx, carol);
    await (await ctx.sack.connect(bob).voidDuel(c)).wait();
    expect(await dec64(ctx, carol)).to.equal(before + 30n * UNIT); // v5: nothing
    expect(await ctx.sack.duelWins(carol.address)).to.equal(1n);
    expect(await ctx.sack.duelWins(bob.address)).to.equal(0n);
  });

  it("a void where neither side opened pays nobody", async () => {
    const a = await newGame(ctx, alice);
    await (await offer(ctx, alice, a)).wait();
    await (await ctx.sack.connect(bob).acceptDuel(a)).wait();
    await skipHour();
    const rc = await (await ctx.sack.connect(carol).voidDuel(a)).wait();
    expect(rc.logs.map((l: any) => { try { return ctx.sack.interface.parseLog(l)?.name; } catch { return null; } })).to.not.include("DuelForfeited");
    expect(await ctx.sack.duelWins(alice.address)).to.equal(0n);
    expect(await ctx.sack.duelWins(bob.address)).to.equal(0n);
  });
});
