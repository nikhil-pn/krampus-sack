import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { replay, EV, SLOTS } from "../shared/replay";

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

    // payout: the guest's haul, in cUSDT, readable only by the guest
    const balH = await ctx.token.confidentialBalanceOf(alice.address);
    const bal = await fhevm.userDecryptEuint(FhevmType.euint64, balH, ctx.tokenAddr, alice);
    expect(bal).to.equal(BigInt(haul) * 1_000_000n);

    // optional full reveal + replay check
    await (await ctx.sack.connect(alice).revealSack(id)).wait();
    const [origin, events, plans] = await ctx.sack.historyHandles(id);
    const all = [...origin, ...events, ...plans];
    const clear: number[] = [];
    for (let i = 0; i < all.length; i += 16) {
      const chunk = all.slice(i, i + 16);
      const res = await fhevm.publicDecrypt(chunk);
      for (const h of chunk) clear.push(Number(res.clearValues[h]));
    }
    const rep = replay(clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48));
    expect(rep.mismatches).to.deep.equal([]);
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

  it("replays many games consistently (randomized stays and plans)", async function () {
    this.timeout(600_000);
    for (let g = 0; g < 4; g++) {
      const id = await newGame(ctx, alice);
      const stayAt = g; // stay from round g on (g=0: never reach... g=3: stay in last round)
      for (let r = 0; r < 4; r++) await play(ctx, alice, id, r < stayAt || g === 0 ? r < stayAt : false, 1 + ((g + r) % 3));
      await (await ctx.sack.connect(alice).openSack(id)).wait();
      const pub = await fhevm.publicDecrypt([await ctx.sack.winnerHandle(id)]);
      const seat = Number(Object.values(pub.clearValues)[0]);
      await (await ctx.sack.crown(id, seat, pub.decryptionProof)).wait();
      await (await ctx.sack.connect(alice).revealSack(id)).wait();
      const [o, e, p] = await ctx.sack.historyHandles(id);
      const all = [...o, ...e, ...p];
      const clear: number[] = [];
      for (let i = 0; i < all.length; i += 16) {
        const res = await fhevm.publicDecrypt(all.slice(i, i + 16));
        for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
      }
      const rep = replay(clear.slice(0, SLOTS), clear.slice(SLOTS, 2 * SLOTS), clear.slice(2 * SLOTS));
      expect(rep.mismatches, `game ${g}`).to.deep.equal([]);
      expect(rep.winner).to.equal(seat);
    }
  });
});
