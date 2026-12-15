"use client";

import { useEffect, useState } from "react";
import { createPublicClient, http, parseAbiItem } from "viem";
import { RPC_URL, SACK_ADDRESS, SACK_DEPLOY_BLOCK, sepolia } from "@/lib/chain";

const OFFERED = parseAbiItem("event DuelOffered(uint256 indexed challengeId, address indexed challenger)");
const ACCEPTED = parseAbiItem("event DuelAccepted(uint256 indexed challengeId, uint256 indexed rivalId, address challenger, address rival)");
const CROWNED = parseAbiItem("event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat)");
const REVEALED = parseAbiItem("event SackRevealed(uint256 indexed id, address indexed guest)");
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

type Dare = { id: bigint; challenger: string; crowned: boolean; beatElves: boolean };

/** Sacks that were offered as duels and still have an open seat: accept one and duel a real player who already
 *  played it. Read from the contract's events; nothing off-chain. */
export default function OpenDares({ me, onAccept, disabled }: { me?: string; onAccept: (id: bigint) => void; disabled?: boolean }) {
  const [dares, setDares] = useState<Dare[] | null>(null);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const c = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
      const head = await c.getBlockNumber();
      const logs = async (event: any) => {
        const out: any[] = [];
        for (let from = SACK_DEPLOY_BLOCK; from <= head; from += 45_000n) {
          const to = from + 44_999n > head ? head : from + 44_999n;
          out.push(...(await c.getLogs({ address: SACK_ADDRESS, event, fromBlock: from, toBlock: to })));
        }
        return out;
      };
      const [offered, accepted, crowned, revealed] = await Promise.all([logs(OFFERED), logs(ACCEPTED), logs(CROWNED), logs(REVEALED)]);
      const taken = new Set(accepted.map((l) => String(l.args.challengeId)));
      const gone = new Set(revealed.map((l) => String(l.args.id)));
      const crown = new Map(crowned.map((l) => [String(l.args.id), Number(l.args.winnerSeat)]));
      const open = offered
        .filter((l) => !taken.has(String(l.args.challengeId)) && !gone.has(String(l.args.challengeId)))
        .filter((l) => !me || l.args.challenger.toLowerCase() !== me.toLowerCase())
        .map((l) => ({ id: l.args.challengeId as bigint, challenger: l.args.challenger as string, crowned: crown.has(String(l.args.challengeId)), beatElves: crown.get(String(l.args.challengeId)) === 0 }))
        .sort((a, b) => Number(b.crowned) - Number(a.crowned) || Number(b.id - a.id));
      if (!stop) setDares(open);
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
        Each was sealed by a real player before they played it: they hid Krampus and the jackpot in your copy. Accept one and you
        play their sack against the same three elves, guessing where they hid him. You can't see their haul, they can't see
        yours, and the chain reveals only who won (+30 cUSDT).
      </p>
      <ul className="dares">
        {dares.slice(0, 4).map((d) => (
          <li key={d.id.toString()}>
            <span>
              <b>Sack #{d.id.toString()}</b> <span className="muted small">by <span className="mono">{short(d.challenger)}</span> · {d.crowned ? (d.beatElves ? "they beat their elves" : "the elves beat them") : "still playing"} · haul hidden</span>
            </span>
            <button className="btn small-btn" onClick={() => onAccept(d.id)} disabled={disabled}>Accept this dare</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
