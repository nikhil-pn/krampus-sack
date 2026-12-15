"use client";

import { useEffect, useState } from "react";
import { createPublicClient, http, parseAbiItem } from "viem";
import { RPC_URL, SACK_ADDRESS, SACK_DEPLOY_BLOCK, addrUrl, sackAbi, sepolia } from "@/lib/chain";
import { Crown } from "./Art";

type Row = { who: string; crowns: number; duels: number; games: number };
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const CROWNED = parseAbiItem("event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat)");
const STARTED = parseAbiItem("event GameStarted(uint256 indexed id, address indexed guest)");
const FORFEIT = parseAbiItem("event DuelForfeited(uint256 indexed challengeId, address winner)");
const DUEL = parseAbiItem("event DuelSettled(uint256 indexed challengeId, uint256 indexed rivalId, uint8 outcome, address winner)");

/** Live counters and a hall of crowns, read straight from the contract's events (nothing off-chain). */
export default function Hall() {
  const [stats, setStats] = useState<{ games: number; crowned: number; elfWins: number; duels: number } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const load = () => (async () => {
      const c = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
      const head = await c.getBlockNumber();
      const logs = async <T,>(event: any): Promise<T[]> => {
        const out: T[] = [];
        for (let from = SACK_DEPLOY_BLOCK; from <= head; from += 45_000n) {
          const to = from + 44_999n > head ? head : from + 44_999n;
          out.push(...((await c.getLogs({ address: SACK_ADDRESS, event, fromBlock: from, toBlock: to })) as T[]));
        }
        return out;
      };
      const [count, started, crowned, duels, forfeits] = await Promise.all([
        c.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "gameCount" }) as Promise<bigint>,
        logs<any>(STARTED), logs<any>(CROWNED), logs<any>(DUEL).catch(() => []), logs<any>(FORFEIT).catch(() => []),
      ]);
      const by = new Map<string, Row>();
      const row = (a: string) => { const k = a.toLowerCase(); if (!by.has(k)) by.set(k, { who: a, crowns: 0, duels: 0, games: 0 }); return by.get(k)!; };
      for (const l of started) row(l.args.guest).games++;
      const winners = new Set<string>();
      for (const l of crowned) if (Number(l.args.winnerSeat) === 0) winners.add(l.args.guest);
      for (const l of [...duels, ...forfeits]) if (l.args.winner && !/^0x0+$/.test(l.args.winner)) winners.add(l.args.winner);
      // The counts come from the contract's own tallies: a tainted crown (see revealSack) never counts,
      // and a duel won by forfeit does.
      await Promise.all([...winners].map(async (w) => {
        const r = row(w);
        const [cr, dw] = await Promise.all([
          c.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "crowns", args: [w as `0x${string}`] }) as Promise<bigint>,
          c.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelWins", args: [w as `0x${string}`] }) as Promise<bigint>,
        ]);
        r.crowns = Number(cr); r.duels = Number(dw);
      }));
      setStats({ games: Number(count), crowned: crowned.length, elfWins: crowned.filter((l) => Number(l.args.winnerSeat) !== 0).length, duels: duels.length + forfeits.length });
      setRows([...by.values()].filter((r) => r.crowns + r.duels > 0).sort((a, b) => b.crowns + b.duels - (a.crowns + a.duels) || b.games - a.games).slice(0, 8));
    })().catch(() => {});
    load();
    const t = setInterval(load, 60_000); // live counters: games, crowns and duels as they happen
    return () => clearInterval(t);
  }, []);

  if (!stats) return null;
  return (
    <section className="section" id="hall">
      <h2>Hall of crowns</h2>
      <div className="cols">
        <div className="card"><div className="big-num">{stats.games}</div><p className="muted small">sacks filled on Sepolia by this contract</p></div>
        <div className="card"><div className="big-num">{stats.crowned - stats.elfWins} : {stats.elfWins}</div><p className="muted small">guests vs elves, crowns verified with KMS proofs</p></div>
        <div className="card"><div className="big-num">{stats.duels}</div><p className="muted small">dares settled (sealed hiding places, encrypted hauls)</p></div>
      </div>
      {rows.length > 0 && (
        <div className="card tablewrap" style={{ marginTop: 16 }}>
          <table className="t">
            <thead><tr><th>guest</th><th>crowns</th><th>duel wins</th><th>sacks</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.who}><td><a className="mono" href={addrUrl(r.who)} target="_blank" rel="noreferrer">{short(r.who)}</a></td><td><Crown size={14} /> {r.crowns}</td><td>{r.duels}</td><td>{r.games}</td></tr>)}</tbody>
          </table>
          <p className="tiny muted">Read live from the contract's Crowned, DuelSettled and GameStarted events. Hauls never appear here: only who won.</p>
        </div>
      )}
    </section>
  );
}
