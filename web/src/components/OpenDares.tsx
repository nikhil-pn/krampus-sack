"use client";

import { useEffect, useState } from "react";
import { createPublicClient, http, parseAbiItem } from "viem";
import { DUEL_PRIZE, DUEL_PRIZES_PER_DAY, RPC_URL, SACK_ADDRESS, SACK_DEPLOY_BLOCK, sackAbi, sepolia } from "@/lib/chain";

const OFFERED = parseAbiItem("event DuelOffered(uint256 indexed challengeId, address indexed challenger)");
const ACCEPTED = parseAbiItem("event DuelAccepted(uint256 indexed challengeId, uint256 indexed rivalId, address challenger, address rival)");
const CANCELLED = parseAbiItem("event DuelCancelled(uint256 indexed challengeId)");
const REVEALED = parseAbiItem("event SackRevealed(uint256 indexed id, address indexed guest)");
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const SHOWN = 4;

type Dare = { id: bigint; challenger: string; sealedAt: number | null };

function ago(t: number | null, now: number) {
  if (!t) return "";
  const m = Math.max(0, Math.round((now - t) / 60));
  if (m < 1) return "sealed just now";
  if (m < 60) return `sealed ${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `sealed ${h} h ago` : `sealed ${Math.round(h / 24)} days ago`;
}

/** Sealed dares still waiting for a rival: offered sacks with duel state 0 (not accepted, not cancelled, not
 *  revealed); their challenger waits at round 0 until someone accepts. Read from the contract; nothing off-chain. */
export default function OpenDares({ me, onAccept, disabled }: { me?: string; onAccept: (id: bigint) => void; disabled?: boolean }) {
  const [dares, setDares] = useState<Dare[] | null>(null);
  const [now, setNow] = useState(() => Date.now() / 1000);

  useEffect(() => {
    let stop = false;
    const c = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
    const times = new Map<string, number>(); // block number → timestamp, cached across refreshes
    const load = async () => {
      const head = await c.getBlockNumber();
      const logs = async (event: any) => {
        const out: any[] = [];
        for (let from = SACK_DEPLOY_BLOCK; from <= head; from += 45_000n) {
          const to = from + 44_999n > head ? head : from + 44_999n;
          out.push(...(await c.getLogs({ address: SACK_ADDRESS, event, fromBlock: from, toBlock: to })));
        }
        return out;
      };
      const [offered, accepted, cancelled, revealed] = await Promise.all([logs(OFFERED), logs(ACCEPTED), logs(CANCELLED), logs(REVEALED)]);
      const closed = new Set([...accepted.map((l) => String(l.args.challengeId)), ...cancelled.map((l) => String(l.args.challengeId)), ...revealed.map((l) => String(l.args.id))]);
      const candidates = offered
        .filter((l) => !closed.has(String(l.args.challengeId)))
        .filter((l) => !me || l.args.challenger.toLowerCase() !== me.toLowerCase())
        .sort((a, b) => Number(b.blockNumber - a.blockNumber)); // newest first: their challenger is most likely still there
      // Double-check the few we show against the contract (state 0 = open) and date them by the DuelOffered block.
      const open: Dare[] = [];
      for (const l of candidates) {
        if (open.length >= SHOWN) break;
        const id = l.args.challengeId as bigint;
        const r = (await c.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelInfo", args: [id] })) as unknown as any[];
        if (Number(r[1]) !== 0 || (r[0] as bigint) !== 0n) continue;
        const key = String(l.blockNumber);
        if (!times.has(key)) {
          const blk = await c.getBlock({ blockNumber: l.blockNumber }).catch(() => null);
          if (blk) times.set(key, Number(blk.timestamp));
        }
        open.push({ id, challenger: l.args.challenger as string, sealedAt: times.get(key) ?? null });
      }
      if (!stop) { setDares(open); setNow(Date.now() / 1000); }
    };
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 30_000);
    return () => { stop = true; clearInterval(t); };
  }, [me]);

  if (!dares || dares.length === 0) return null;
  return (
    <div className="card duel-invite">
      <h3>Open dares: {dares.length} sealed {dares.length === 1 ? "sack is" : "sacks are"} waiting for a rival</h3>
      <p className="muted small">
        Each player sealed where Krampus and the jackpot hide in their rival's sack, and is waiting at round 1. Accept one and you hide
        Krampus and the jackpot in theirs; then you both play at the same time, against the same three elves. Neither of you sees the
        other's hiding places or haul, and the chain reveals only who won (+{DUEL_PRIZE} cUSDT, at most {DUEL_PRIZES_PER_DAY} prizes a day).
      </p>
      <ul className="dares">
        {dares.map((d) => (
          <li key={d.id.toString()}>
            <span>
              <b>Sack #{d.id.toString()}</b> <span className="muted small">by <span className="mono">{short(d.challenger)}</span> · waiting for a rival{d.sealedAt ? `, ${ago(d.sealedAt, now)}` : ""}</span>
            </span>
            <button className="btn small-btn" onClick={() => onAccept(d.id)} disabled={disabled}>Accept this dare</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
