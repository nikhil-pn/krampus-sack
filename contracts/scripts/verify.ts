// Verify any revealed Krampus Sack game from a terminal: no wallet, no key, no browser.
// Public-decrypts the full history through the Zama relayer and replays it with the shared rules.
// Run: GAME=2 npx hardhat run scripts/verify.ts --network sepolia
import { ethers, fhevm, network } from "hardhat";
import { publicDecryptRetry } from "./retry";
import fs from "fs";
import { checkLayout, replay, EVENT_NAMES } from "../shared/replay";

const SEAT = ["Guest", "Holly", "Tinsel", "Grub"];
const STATUS = ["none", "playing", "opened", "crowned"];
const DUEL = ["open", "live", "judged", "settled", "void", "cancelled"];
const OUTCOME = ["challenger won", "tie, Krampus's coin to the challenger", "rival won", "tie, Krampus's coin to the rival"];

async function main() {
  await fhevm.initializeCLIApi();
  // DEPLOYMENT=v4 checks a game on an older contract (deployments-public/sepolia-v4.json)
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}${process.env.DEPLOYMENT ? "-" + process.env.DEPLOYMENT : ""}.json`, "utf8"));
  const id = BigInt(process.env.GAME || "0");
  const sack: any = await ethers.getContractAt("KrampusSack", dep.KrampusSack);
  const [guest, status, round, winnerSeat, revealed] = await sack.gameInfo(id);
  console.log(`KrampusSack ${dep.KrampusSack} on ${network.name}, game #${id}`);
  console.log(`guest ${guest}, status ${STATUS[Number(status)]}, rounds ${round}/4, crowned seat ${Number(status) === 3 ? SEAT[Number(winnerSeat)] : "-"}`);

  // v7 and later: elves also chase the leader. Older deployments replay with the earlier rule.
  const ver = Number((process.env.DEPLOYMENT || "v7").replace(/\D/g, "")) || 7;
  let duel: { cid: bigint; rival: bigint; state: number; outcome: number } | null = null;
  try {
    const cid = (await sack.challengeOf(id)) || id;
    const [rival, dstate, outcome] = await sack.duelInfo(cid);
    if (rival > 0n) {
      duel = { cid, rival, state: Number(dstate), outcome: Number(outcome) };
      console.log(`duel: sack #${cid} vs sack #${rival}, ${DUEL[Number(dstate)]}${Number(dstate) === 3 ? `: ${OUTCOME[Number(outcome)]}` : ""}`);
    }
  } catch { /* contract before duels */ }
  if (!revealed) { console.log("The guest has not revealed this sack; only the crowned seat is public."); return; }

  const [o, e, p] = await sack.historyHandles(id);
  const [th, hl] = await sack.seatHandles(id);
  let layoutH: string[] = [];
  try { const [t, j] = await sack.recapHandles(id); layoutH = [t, j]; } catch { /* contract before hiding places (v1–v5) */ }
  const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl, ...layoutH];
  const clear: number[] = [];
  for (let i = 0; i < all.length; i += 16) {
    const res = await publicDecryptRetry(fhevm, all.slice(i, i + 16));
    for (const h of all.slice(i, i + 16)) clear.push(Number(res.clearValues[h]));
  }
  const [origin, events, plans] = [clear.slice(0, 16), clear.slice(16, 32), clear.slice(32, 48)];
  const thresholds = [0, ...clear.slice(48, 51)];
  const hauls = clear.slice(51, 55);
  const rep = replay(origin, events, plans, thresholds, hauls, { chase: ver >= 7 });
  console.log(`\nslot  round seat    draw  event               bell plan  replay`);
  for (let i = 0; i < 16; i++) {
    const bad = rep.mismatches.includes(i) || rep.planMismatches.includes(i);
    console.log(`${String(i).padStart(4)}  ${Math.floor(i / 4) + 1}     ${SEAT[i % 4].padEnd(7)} ${String(origin[i]).padStart(4)}  ${EVENT_NAMES[events[i]].padEnd(19)} ${String(plans[i]).padStart(9)}  ${bad ? "MISMATCH" : "ok"}`);
  }
  console.log(`\nelf stop thresholds: Holly ${thresholds[1]}, Tinsel ${thresholds[2]}, Grub ${thresholds[3]}`);
  console.log(`final hauls (contract): ${hauls.join(" / ")}; replayed: ${rep.hauls.join(" / ")}`);
  console.log(`winner (replayed): ${SEAT[rep.winner]}; crowned on-chain: ${SEAT[Number(winnerSeat)]}`);
  let layoutOk = true;
  if (layoutH.length) {
    const [trap, treat] = clear.slice(55, 57);
    layoutOk = checkLayout(origin, trap, treat);
    // A rival's sack carries the challenger's sealed places; from v7 a challenger's sack carries the rival's.
    const by = !duel ? "the house (FHE random)" : duel.cid !== id ? "the challenger (a sealed dare)" : ver >= 7 ? "the rival (sealed when accepting the dare)" : "the house (FHE random)";
    console.log(`hiding places, chosen by ${by}: Krampus in the guest's gift ${trap + 1}, jackpot in gift ${treat + 1}: ${layoutOk ? "ok (draws 0 and 15)" : "MISMATCH"}`);
  }
  // When both sacks of a settled dare are revealed, check the published outcome against the two revealed hauls.
  let duelOk = true;
  if (duel && duel.state === 3) {
    const otherId = duel.cid === id ? duel.rival : duel.cid;
    const [, , , , otherRevealed] = await sack.gameInfo(otherId);
    if (otherRevealed) {
      const [, otherHauls] = await sack.seatHandles(otherId);
      const res = await publicDecryptRetry(fhevm, [otherHauls[0]]);
      const other = Number(res.clearValues[otherHauls[0]]);
      const [hc, hr] = duel.cid === id ? [hauls[0], other] : [other, hauls[0]];
      const expect = hc > hr ? [0] : hc < hr ? [2] : [1, 3];
      duelOk = expect.includes(duel.outcome);
      console.log(`dare check: challenger haul ${hc}, rival haul ${hr} (both revealed) -> published "${OUTCOME[duel.outcome]}": ${duelOk ? "ok" : "MISMATCH"}`);
    } else console.log(`dare check: sack #${otherId} is not revealed, so the outcome can't be recomputed from public data`);
  }
  const fair = rep.ok && rep.winner === Number(winnerSeat) && layoutOk && duelOk;
  console.log(`\nverdict: ${fair ? "FAIR: every draw, elf move, bell plan and haul matches the published rules" : "NOT FAIR: see mismatches above"}`);
  if (!fair) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });
