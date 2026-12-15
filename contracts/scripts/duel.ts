// Play one full duel on Sepolia end to end: two players, the same sealed sack, an encrypted
// head-to-head. Prints a timed proof log and writes deployments-public/<network>-duel-<id>.txt.
// Run: DEPLOYER_PRIVATE_KEY=... RIVAL_PRIVATE_KEY=... npx hardhat run scripts/duel.ts --network sepolia
// Optional: MOVES_A / MOVES_B = "r1,r2,r3,s" (r<plan> = reach with bell plan, s = stay), REVEAL=0 to skip reveals,
// DARE / BACK = "trap,treat" (gift numbers 1..4): where the challenger hides Krampus and the jackpot in the rival's sack,
// and (v7) where the rival hides them in the challenger's sack when accepting.
import { ethers, fhevm, network } from "hardhat";
import { publicDecryptRetry } from "./retry";
import { FhevmType } from "@fhevm/hardhat-plugin";
import fs from "fs";
import { replay, EVENT_NAMES } from "../shared/replay";

const t0 = Date.now();
const log: string[] = [];
const lap = (m: string) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`; console.log(l); log.push(l); };
const parse = (s: string): [boolean, number][] => s.split(",").map((x) => (x.trim() === "s" ? [false, 4] : [true, Number(x.trim().slice(1)) || 1]));
const OUT = ["challenger won", "tie: Krampus's coin to the challenger", "rival won", "tie: Krampus's coin to the rival"];

async function main() {
  await fhevm.initializeCLIApi();
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}.json`, "utf8"));
  const [alice] = await ethers.getSigners();
  const bob = new ethers.Wallet(process.env.RIVAL_PRIVATE_KEY!, ethers.provider);
  const addr = dep.KrampusSack;
  const sack: any = await ethers.getContractAt("KrampusSack", addr);
  const cusdt = await ethers.getContractAt(["function confidentialBalanceOf(address) view returns (bytes32)"], dep.cUSDT);
  const bal = async (who: any) => { const h = await cusdt.confidentialBalanceOf(who.address); return /^0x0+$/.test(h) ? 0n : await fhevm.userDecryptEuint(FhevmType.euint64, h, dep.cUSDT, who); };
  const d8 = async (who: any, h: string) => Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, addr, who));
  const movesA = parse(process.env.MOVES_A || "r1,r2,r3,r1");
  const movesB = parse(process.env.MOVES_B || "r2,r3,s,s");

  if ((await ethers.provider.getBalance(bob.address)) < ethers.parseEther("0.003")) {
    await (await alice.sendTransaction({ to: bob.address, value: ethers.parseEther("0.01") })).wait();
    lap(`funded rival ${bob.address} with 0.01 SepETH`);
  }

  let rc = await (await sack.connect(alice).newGame()).wait();
  const a = await sack.lastGameOf(alice.address);
  lap(`challenger ${alice.address} newGame #${a} tx ${rc.hash} gas ${rc.gasUsed}`);
  const [trap, treat] = (process.env.DARE || "2,1").split(",").map((x) => Number(x) - 1); // gift numbers 1..4
  const encD = await fhevm.createEncryptedInput(addr, alice.address).add8(trap).add8(treat).encrypt();
  rc = await (await sack.connect(alice).offerDuel(a, encD.handles[0], encD.handles[1], encD.inputProof)).wait();
  lap(`challenger seals the dare on #${a}: Krampus in the rival's gift ${trap + 1}, jackpot in gift ${treat + 1} (2 encrypted euint8, one proof) tx ${rc.hash} gas ${rc.gasUsed}`);
  // v7: the challenger's sack waits for the rival's seal
  try {
    const encW = await fhevm.createEncryptedInput(addr, alice.address).addBool(true).add8(1).encrypt();
    await sack.connect(alice).playRound.staticCall(a, encW.handles[0], encW.handles[1], encW.inputProof);
    lap(`challenger plays before the rival accepted: ALLOWED (bug)`);
  } catch (e: any) {
    lap(`challenger tries to play before anyone accepted: refused (${e?.revert?.name ?? e?.shortMessage ?? "reverted"})`);
  }
  const [bTrap, bTreat] = (process.env.BACK || "1,3").split(",").map((x) => Number(x) - 1);
  const encB = await fhevm.createEncryptedInput(addr, bob.address).add8(bTrap).add8(bTreat).encrypt();
  rc = await (await sack.connect(bob).acceptDuel(a, encB.handles[0], encB.handles[1], encB.inputProof)).wait();
  const b = await sack.lastGameOf(bob.address);
  lap(`rival ${bob.address} acceptDuel(#${a}) and seals the challenger's sack: Krampus in gift ${bTrap + 1}, jackpot in gift ${bTreat + 1} (encrypted) -> game #${b} tx ${rc.hash} gas ${rc.gasUsed}`);
  const [oa] = await sack.historyHandles(a);
  const [ob] = await sack.historyHandles(b);
  lap(`same elves: ${oa.every((h: string, i: number) => (i % 4 === 0 ? h !== ob[i] : h === ob[i])) ? "the 12 elf draw handles are identical; each player's 4 gifts are fresh ciphertexts with the hiding places the other sealed" : "MISMATCH"}`);

  // interleave the two players' rounds
  for (let r = 0; r < 4; r++) {
    for (const [who, id, moves, name] of [[alice, a, movesA, "challenger"], [bob, b, movesB, "rival"]] as const) {
      const [reach, plan] = moves[r];
      const enc = await fhevm.createEncryptedInput(addr, who.address).addBool(reach).add8(plan).encrypt();
      rc = await (await sack.connect(who).playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
      const [haulH, , , , mine] = await sack.guestHandles(id);
      lap(`${name} round ${r + 1} (${reach ? `reach, bell plan elf ${plan}` : "stay"}) tx ${rc.hash} gas ${rc.gasUsed}: private view "${EVENT_NAMES[await d8(who, mine[r])]}", haul ${await d8(who, haulH)}`);
    }
  }
  // the rival cannot read the challenger's haul
  const [haulA] = await sack.guestHandles(a);
  let denied = false;
  try { await d8(bob, haulA); } catch { denied = true; }
  lap(`rival tries to user-decrypt the challenger's haul: ${denied ? "denied by the ACL" : "ALLOWED (bug)"}`);

  const before = [await bal(alice), await bal(bob)];
  for (const [who, id, name] of [[alice, a, "challenger"], [bob, b, "rival"]] as const) {
    rc = await (await sack.connect(who).openSack(id)).wait();
    lap(`${name} openSack #${id} tx ${rc.hash} gas ${rc.gasUsed}`);
    const pub = await publicDecryptRetry(fhevm, [await sack.winnerHandle(id)]);
    const seat = Number(Object.values(pub.clearValues)[0]);
    rc = await (await sack.crown(id, seat, pub.decryptionProof)).wait();
    lap(`${name} crown #${id}: seat ${seat} ${seat === 0 ? "(beat the elves)" : "(an elf won)"} tx ${rc.hash}`);
    const [t, j, rk, am] = await sack.recapHandles(id);
    const [vt, vj, vr, va] = [await d8(who, t), await d8(who, j), await d8(who, rk), await d8(who, am)];
    lap(`${name}'s private recap (decrypted by ${name} only): Krampus was in gift ${vt + 1}, the jackpot in gift ${vj + 1}${name === "rival" ? " (the challenger's sealed places)" : " (the rival's sealed places)"}; place ${vr} of 4; ambushed rounds ${[0, 1, 2, 3].filter((r) => va & (1 << r)).map((r) => r + 1).join(",") || "none"}`);
  }
  const [, state, , result] = await sack.duelInfo(a);
  lap(`duel state after both opens: ${["open", "live", "judged", "settled"][Number(state)]}, result handle ${result}`);
  const pub = await publicDecryptRetry(fhevm, [result]);
  const outcome = Number(Object.values(pub.clearValues)[0]);
  rc = await (await sack.settleDuel(a, outcome, pub.decryptionProof)).wait();
  lap(`settleDuel (checkSignatures): ${OUT[outcome]} tx ${rc.hash} gas ${rc.gasUsed}`);
  const after = [await bal(alice), await bal(bob)];
  const hA = await d8(alice, (await sack.guestHandles(a))[0]);
  const hB = await d8(bob, (await sack.guestHandles(b))[0]);
  lap(`private hauls (each decrypted by its own player only): challenger ${hA}, rival ${hB} -> expected ${OUT[hA > hB ? 0 : hA === hB ? 1 : 2]}`);
  lap(`cUSDT received this duel incl. game payouts: challenger ${Number(after[0] - before[0]) / 1e6}, rival ${Number(after[1] - before[1]) / 1e6}`);

  if (process.env.REVEAL !== "0") {
    for (const [who, id, name] of [[alice, a, "challenger"], [bob, b, "rival"]] as const) {
      rc = await (await sack.connect(who).revealSack(id)).wait();
      const [o, e, p] = await sack.historyHandles(id);
      const [th, hl] = await sack.seatHandles(id);
      const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl];
      const clear: number[] = [];
      for (let i = 0; i < all.length; i += 16) {
        const res = await publicDecryptRetry(fhevm, all.slice(i, i + 16));
        for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
      }
      const thresholds = [0, ...clear.slice(48, 51)];
      const rep = replay(clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48), thresholds, clear.slice(51, 55));
      const evs = clear.slice(16, 32);
      lap(`${name} revealSack #${id} tx ${rc.hash}; replay ok=${rep.ok} hauls=${rep.hauls.join("/")} bells rang=${evs.filter((x) => x === 4).length} krampus took=${evs.filter((x) => x === 5).length} draws=${clear.slice(0, 16).join(",")}`);
    }
  }
  fs.writeFileSync(`deployments-public/${network.name}-${process.env.TAG ?? "v7"}-duel-${a}.txt`, log.join("\n") + "\n");
}
main().catch((e) => { console.error(e); process.exit(1); });
