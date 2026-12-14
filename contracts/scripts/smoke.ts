// Play one full game on Sepolia end to end and print a timed proof log.
// Run: DEPLOYER_PRIVATE_KEY=... npx hardhat run scripts/smoke.ts --network sepolia
import { ethers, fhevm, network } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import fs from "fs";
import { replay, EVENT_NAMES } from "../shared/replay";

const t0 = Date.now();
const log: string[] = [];
const lap = (m: string) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`; console.log(l); log.push(l); };

async function main() {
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
  const reachPlan: [boolean, number][] = [[true, 1], [true, 2], [true, 3], [false, 1]];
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
  const pub = await fhevm.publicDecrypt([wH]);
  const seat = Number(Object.values(pub.clearValues)[0]);
  lap(`public decrypt: winner seat ${seat}`);
  rc = await (await sack.crown(id, seat, pub.decryptionProof)).wait();
  lap(`crown (checkSignatures) tx ${rc.hash} gas ${rc.gasUsed}`);
  const bal = await fhevm.userDecryptEuint(FhevmType.euint64, await cusdt.confidentialBalanceOf(me.address), dep.cUSDT, me);
  lap(`guest's private cUSDT balance: ${Number(bal) / 1e6} (this game paid ${Number(bal - balBefore) / 1e6}; ${seat === 0 ? "won: haul x3" : "lost: haul x1"})`);
  rc = await (await sack.revealSack(id)).wait();
  lap(`revealSack tx ${rc.hash} gas ${rc.gasUsed}`);
  const [o, e, p] = await sack.historyHandles(id);
  const [th, hl] = await sack.seatHandles(id);
  const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl];
  const clear: number[] = [];
  for (let i = 0; i < all.length; i += 16) {
    const res = await fhevm.publicDecrypt(all.slice(i, i + 16));
    for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
  }
  const thresholds = [0, ...clear.slice(48, 51)];
  const rep = replay(clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48), thresholds, clear.slice(51, 55));
  lap(`replay: ok=${rep.ok} hauls=${rep.hauls.join("/")} winner=${rep.winner} elf thresholds=${thresholds.slice(1).join("/")} elf plans checked=${rep.planMismatches.length === 0} draws=${clear.slice(0, 16).join(",")}`);
  fs.writeFileSync(`deployments-public/${network.name}-smoke-game-${id}.txt`, log.join("\n") + "\n");
}
main().catch((e) => { console.error(e); process.exit(1); });
