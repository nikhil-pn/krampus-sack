// Rebuild docs/PROOF.md from the contract's own events: every game, round, open, crown, reveal and duel on the
// live contract, each linked to its Sepolia transaction. No key needed.
// Run: npx hardhat run scripts/proof.ts --network sepolia
import { ethers, network } from "hardhat";
import fs from "fs";

const SEAT = ["the guest", "Holly", "Tinsel", "Grub"];
const OUTCOME = ["challenger won", "tie, Krampus's coin to the challenger", "rival won", "tie, Krampus's coin to the rival"];
const tx = (h: string, label: string) => `[${label}](https://sepolia.etherscan.io/tx/${h})`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

async function main() {
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}.json`, "utf8"));
  const sack: any = await ethers.getContractAt("KrampusSack", dep.KrampusSack);
  const prize = String(await sack.DUEL_PRIZE());
  const head = await ethers.provider.getBlockNumber();
  const all: any[] = [];
  for (let from = dep.deployBlock; from <= head; from += 40_000) {
    const to = Math.min(from + 39_999, head);
    all.push(...(await sack.queryFilter("*" as any, from, to)));
  }
  const ev = (name: string) => all.filter((l) => l.fragment?.name === name);

  type G = { id: number; guest: string; start: string; rounds: string[]; open?: string; paid?: boolean; crown?: string; seat?: number; reveal?: string; role: string };
  const games = new Map<number, G>();
  for (const l of ev("GameStarted")) games.set(Number(l.args.id), { id: Number(l.args.id), guest: l.args.guest, start: l.transactionHash, rounds: [], role: "solo" });
  for (const l of ev("RoundPlayed")) games.get(Number(l.args.id))?.rounds.push(l.transactionHash);
  for (const l of ev("SackOpened")) { const g = games.get(Number(l.args.id)); if (g) { g.open = l.transactionHash; g.paid = l.args.paid; } }
  for (const l of ev("Crowned")) { const g = games.get(Number(l.args.id)); if (g) { g.crown = l.transactionHash; g.seat = Number(l.args.winnerSeat); } }
  for (const l of ev("SackRevealed")) { const g = games.get(Number(l.args.id)); if (g) g.reveal = l.transactionHash; }

  type D = { cid: number; rid?: number; offer?: string; accept?: string; judged?: string; settle?: string; outcome?: number; winner?: string; voided?: string };
  const duels = new Map<number, D>();
  const duel = (cid: number) => { if (!duels.has(cid)) duels.set(cid, { cid }); return duels.get(cid)!; };
  for (const l of ev("DuelOffered")) duel(Number(l.args.challengeId)).offer = l.transactionHash;
  for (const l of ev("DuelAccepted")) {
    const d = duel(Number(l.args.challengeId));
    d.rid = Number(l.args.rivalId); d.accept = l.transactionHash;
    const c = games.get(d.cid), r = games.get(d.rid);
    if (c) c.role = `challenger (vs #${d.rid})`;
    if (r) r.role = `rival (of #${d.cid})`;
  }
  for (const l of ev("DuelJudged")) duel(Number(l.args.challengeId)).judged = l.transactionHash;
  for (const l of ev("DuelSettled")) { const d = duel(Number(l.args.challengeId)); d.settle = l.transactionHash; d.outcome = Number(l.args.outcome); d.winner = l.args.winner; }
  for (const l of ev("DuelVoided")) duel(Number(l.args.challengeId)).voided = l.transactionHash;

  const gs = [...games.values()].sort((a, b) => a.id - b.id);
  const ds = [...duels.values()].filter((d) => d.rid).sort((a, b) => a.cid - b.cid);
  const crowned = gs.filter((g) => g.crown);
  const guestWins = crowned.filter((g) => g.seat === 0).length;
  const txCount = all.reduce((s, l) => s.add(l.transactionHash), new Set<string>()).size;

  const out: string[] = [];
  out.push("# On-chain proof", "");
  out.push(`Generated from the contract's own events by [\`contracts/scripts/proof.ts\`](../contracts/scripts/proof.ts) at block ${head} (${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC). Re-run it with no key: \`npx hardhat run scripts/proof.ts --network sepolia\`.`, "");
  out.push(`- Contract v6: [\`${dep.KrampusSack}\`](https://sepolia.etherscan.io/address/${dep.KrampusSack}), deployed in ${tx(dep.deployTx, "this transaction")} (block ${dep.deployBlock}); treasury funded with 1,000,000 test cUSDT in ${tx(dep.treasuryTx, "this transaction")}. Source verified on [Sourcify](https://repo.sourcify.dev/11155111/${dep.KrampusSack}).`);
  out.push(`- **${gs.length} games**, ${crowned.length} crowned (guest ${guestWins} : elves ${crowned.length - guestWins}), ${gs.filter((g) => g.reveal).length} revealed for public replay, **${ds.length} duels** (${ds.filter((d) => d.settle).length} settled), ${txCount} transactions that emitted game events.`);
  out.push(`- Hauls and payouts are not in this table: they are encrypted. Only the crowned seat, the duel outcome and (after a reveal) a game's full history are public.`, "");

  out.push("## Games", "");
  out.push("| Game | Guest | Role | Fill | Rounds | Open (paid?) | Crown | Reveal → replay |");
  out.push("|---|---|---|---|---|---|---|---|");
  for (const g of gs) {
    out.push(`| #${g.id} | \`${short(g.guest)}\` | ${g.role} | ${tx(g.start, "fill")} | ${g.rounds.map((h, i) => tx(h, `R${i + 1}`)).join(" ") || "–"} | ${g.open ? `${tx(g.open, "open")} (${g.paid ? "paid" : "unpaid"})` : "–"} | ${g.crown ? `${tx(g.crown, SEAT[g.seat!])}` : "–"} | ${g.reveal ? `${tx(g.reveal, "reveal")} → [verify](https://krampus-sack.vercel.app/verify/${g.id})` : "–"} |`);
  }
  out.push("");
  if (ds.length) {
    out.push("## Duels", "", "Both games of a dare share the same 12 elf-gift handles, the elf thresholds and the challenger's base draws; the rival's own 4 gifts are rewritten under FHE with the hiding places the challenger sealed. The outcome is computed under FHE when the second sack opens (the judging happens inside that `openSack`), and settled with a KMS proof checked on-chain.", "");
    out.push("| Duel | Offer | Accept | Outcome (KMS-verified) | Settle | Page |");
    out.push("|---|---|---|---|---|---|");
    for (const d of ds) {
      const res = d.voided ? `voided (${tx(d.voided, "tx")})` : d.settle ? `**${OUTCOME[d.outcome!]}**${d.winner && !/^0x0+$/.test(d.winner) ? ` → \`${short(d.winner)}\` +${prize} cUSDT` : ""}` : d.judged ? "judged, not settled yet" : "in play";
      out.push(`| #${d.cid} vs #${d.rid} | ${d.offer ? tx(d.offer, "offer") : "–"} | ${tx(d.accept!, "accept")} | ${res} | ${d.settle ? tx(d.settle, "settle") : "–"} | [/duel/${d.cid}](https://krampus-sack.vercel.app/duel/${d.cid}) |`);
    }
    out.push("");
  }

  out.push("## Earlier versions", "");
  out.push("Each earlier contract is kept with its record in [`contracts/deployments-public/`](../contracts/deployments-public/), and the timed CLI logs of full games are next to it (`sepolia-<version>-game-*.txt`, `*-smoke-game-*.txt`, `*-duel-*.txt`).", "");
  out.push("| Version | Contract | Games |", "|---|---|---|");
  for (const v of ["v1", "v2", "v3", "v4", "v5"]) {
    const f = `deployments-public/${network.name}-${v}.json`;
    if (!fs.existsSync(f)) continue;
    const r = JSON.parse(fs.readFileSync(f, "utf8"));
    let n = "?";
    try { n = String(await (await ethers.getContractAt("KrampusSack", r.KrampusSack)).gameCount()); } catch {}
    out.push(`| ${v} | [\`${r.KrampusSack}\`](https://sepolia.etherscan.io/address/${r.KrampusSack}) | ${n} |`);
  }
  out.push("");
  fs.writeFileSync("../docs/PROOF.md", out.join("\n"));
  console.log(`docs/PROOF.md: ${gs.length} games, ${ds.length} duels, ${txCount} txs`);
}

main().catch((e) => { console.error(e); process.exit(1); });
