// Play full solo games on Sepolia end to end and print a timed proof log per game.
// Run: DEPLOYER_PRIVATE_KEY=... npx hardhat run scripts/smoke.ts --network sepolia
// Options: GAMES=3 (how many), MOVES="r1,r2,r3,s;r2,s,s,s" (one list per game, cycled; rN = reach with the bell
// planned on elf N, s = stay), REVEAL=0 to keep the games sealed, TAG=v5 for the log file name,
// OFFER=1 to seal each sack as a dare right after filling it (an open dare anyone can accept; implies REVEAL=0).
// The hiding places for the rival's copy are random per game unless DARE="trap,treat" (gift numbers 1..4) is set.
import { ethers, fhevm, network } from "hardhat";
import { publicDecryptRetry } from "./retry";
import { FhevmType } from "@fhevm/hardhat-plugin";
import fs from "fs";
import { replay, EVENT_NAMES } from "../shared/replay";

let t0 = Date.now();
let log: string[] = [];
const lap = (m: string) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`; console.log(l); log.push(l); };

const parse = (m: string): [boolean, number][] => m.split(",").map((x) => (x.trim() === "s" ? [false, 1] : [true, Number(x.trim().slice(1)) || 1]));
const STRATS = (process.env.MOVES || "r1,r2,r3,s;r2,r3,r1,r2;r3,r1,s,s;r1,r1,r2,r3").split(";").map(parse);

async function main() {
  const games = Number(process.env.GAMES || "1");
  for (let i = 0; i < games; i++) {
    t0 = Date.now(); log = [];
    try { await playOne(STRATS[i % STRATS.length]); } catch (e: any) { console.error(`game ${i + 1} failed: ${e?.shortMessage || e?.message}`); }
  }
}

async function playOne(reachPlan: [boolean, number][]) {
  await fhevm.initializeCLIApi();
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}.json`, "utf8"));
  const [me] = await ethers.getSigners();
  const sack: any = await ethers.getContractAt("KrampusSack", dep.KrampusSack);
  const cusdt = await ethers.getContractAt(["function confidentialBalanceOf(address) view returns (bytes32)"], dep.cUSDT);
  const balH0 = await cusdt.confidentialBalanceOf(me.address);
  const balBefore = /^0x0+$/.test(balH0) ? 0n : await fhevm.userDecryptEuint(FhevmType.euint64, balH0, dep.cUSDT, me);
  const addr = dep.KrampusSack;
  const d8 = async (h: string) => Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, addr, me));

  let rc = await (await sack.newGame()).wait();
  const id = await sack.lastGameOf(me.address);
  lap(`newGame #${id} tx ${rc.hash} gas ${rc.gasUsed}`);
  const offer = process.env.OFFER === "1";
  if (offer) {
    const pick = (process.env.DARE || "").split(",").map((x) => Number(x) - 1);
    const trap = pick.length === 2 && pick.every((x) => x >= 0 && x < 4) ? pick[0] : Math.floor(Math.random() * 4);
    let treat = pick.length === 2 && pick.every((x) => x >= 0 && x < 4) ? pick[1] : Math.floor(Math.random() * 4);
    if (treat === trap) treat = (trap + 1) % 4;
    const encD = await fhevm.createEncryptedInput(addr, me.address).add8(trap).add8(treat).encrypt();
    rc = await (await sack.offerDuel(id, encD.handles[0], encD.handles[1], encD.inputProof)).wait();
    lap(`offerDuel #${id}: sealed dare (Krampus in the rival's gift ${trap + 1}, jackpot in gift ${treat + 1}; encrypted) tx ${rc.hash} gas ${rc.gasUsed}`);
    // v7: a sealed dare waits for its rival (the keeper plays it once someone accepts)
    lap(`sack #${id} now waits for a rival: they seal where Krampus hides in this sack when they accept`);
    fs.writeFileSync(`deployments-public/${network.name}-${process.env.TAG ?? "v7"}-dare-${id}.txt`, log.join("\n") + "\n");
    return;
  }
  for (let r = 0; r < 4; r++) {
    const [reach, plan] = reachPlan[r];
    const enc = await fhevm.createEncryptedInput(addr, me.address).addBool(reach).add8(plan).encrypt();
    lap(`round ${r + 1} inputs encrypted (reach=${reach}, plan=elf ${plan})`);
    rc = await (await sack.playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
    lap(`round ${r + 1} tx ${rc.hash} gas ${rc.gasUsed}`);
    const [haulH, , , whisperH, mine] = await sack.guestHandles(id);
    const [ev, haul, wh] = [await d8(mine[r]), await d8(haulH), await d8(whisperH)];
    lap(`round ${r + 1} private view: pulled "${EVENT_NAMES[ev]}", haul ${haul}, leading elf = seat ${wh}`);
  }
  rc = await (await sack.openSack(id)).wait();
  lap(`openSack tx ${rc.hash} gas ${rc.gasUsed}`);
  const wH = await sack.winnerHandle(id);
  const pub = await publicDecryptRetry(fhevm, [wH]);
  const seat = Number(Object.values(pub.clearValues)[0]);
  lap(`public decrypt: winner seat ${seat}`);
  rc = await (await sack.crown(id, seat, pub.decryptionProof)).wait();
  lap(`crown (checkSignatures) tx ${rc.hash} gas ${rc.gasUsed}`);
  const bal = await fhevm.userDecryptEuint(FhevmType.euint64, await cusdt.confidentialBalanceOf(me.address), dep.cUSDT, me);
  lap(`guest's private cUSDT balance: ${Number(bal) / 1e6} (this game paid ${Number(bal - balBefore) / 1e6}; ${seat === 0 ? "won: haul x3" : "lost: haul x1"})`);
  if (process.env.REVEAL === "0" || offer) { fs.writeFileSync(`deployments-public/${network.name}-${process.env.TAG ?? "v7"}-${offer ? "dare" : "game"}-${id}.txt`, log.join("\n") + "\n"); return; }
  rc = await (await sack.revealSack(id)).wait();
  lap(`revealSack tx ${rc.hash} gas ${rc.gasUsed}`);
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
  lap(`replay: ok=${rep.ok} hauls=${rep.hauls.join("/")} winner=${rep.winner} elf thresholds=${thresholds.slice(1).join("/")} elf plans checked=${rep.planMismatches.length === 0} bells rang=${evs.filter((x) => x === 4).length} krampus took=${evs.filter((x) => x === 5).length} jackpots=${evs.filter((x) => x === 3).length} draws=${clear.slice(0, 16).join(",")}`);
  fs.writeFileSync(`deployments-public/${network.name}-${process.env.TAG ?? "v7"}-game-${id}.txt`, log.join("\n") + "\n");
}
main().catch((e) => { console.error(e); process.exit(1); });
