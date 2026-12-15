"use client";

import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { loadBurner } from "@/lib/burner";
import { makeSdk } from "@/lib/sdk";
import { SACK_ADDRESS, STATUS, addrUrl, sackAbi } from "@/lib/chain";
import { decryptPublic, readGame, type GameInfo } from "@/lib/game";
import { replay, checkLayout, EVENT_NAMES, type ReplayResult } from "@/lib/shared/replay";

const NAMES = ["Guest", "Holly", "Tinsel", "Grub"];
const giftOf = (r: number, round: number) => (r < 2 + round ? "Krampus" : r >= 15 ? "jackpot" : r >= 11 ? "big" : r >= 6 ? "small" : "coal");

export default function Verify({ id }: { id: string }) {
  const [info, setInfo] = useState<GameInfo | null>(null);
  const [msg, setMsg] = useState("Reading the game from Sepolia…");
  const [rep, setRep] = useState<ReplayResult | null>(null);
  const [layout, setLayout] = useState<{ trap: number; treat: number; ok: boolean; by: string } | null>(null);
  const [plans, setPlans] = useState<number[]>([]);
  const [thresholds, setThresholds] = useState<number[] | null>(null);
  const [err, setErr] = useState("");
  /** The message is a final state (no such game, not revealed), not a step in progress: no spinner. */
  const [final, setFinal] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const b = loadBurner();
        const gid = BigInt(id);
        const gi = await readGame(b, gid);
        setInfo(gi);
        if (gi.status === 0) { setMsg("No such game."); setFinal(true); return; }
        if (!gi.sackRevealed) { setMsg("The guest has not revealed this sack. Only the winning seat is public."); setFinal(true); return; }
        setMsg("Public-decrypting the full history through the relayer…");
        const sdk = makeSdk(b);
        const [o, e, p] = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "historyHandles", args: [gid] })) as unknown as [Hex[], Hex[], Hex[]];
        const [th, hl] = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "seatHandles", args: [gid] })) as unknown as [Hex[], Hex[]];
        const [trapH, treatH] = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "recapHandles", args: [gid] })) as unknown as Hex[];
        const cid = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "challengeOf", args: [gid] })) as bigint;
        // v7 dares are symmetric: a challenger's sack carries the hiding places its rival sealed at accept.
        const rivalId = cid > 0n ? 0n : ((await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelInfo", args: [gid] })) as unknown as any[])[0] as bigint;
        const all = [...o, ...e, ...p, th[1], th[2], th[3], ...hl, trapH, treatH];
        const clear: Record<string, unknown> = {};
        for (let i = 0; i < all.length; i += 16) {
          const res = await decryptPublic(sdk, all.slice(i, i + 16));
          Object.assign(clear, res.clearValues);
        }
        const n = (h: Hex) => Number(clear[h]);
        const thresholds = [0, n(th[1]), n(th[2]), n(th[3])];
        const r = replay(o.map(n), e.map(n), p.map(n), thresholds, hl.map(n));
        setThresholds(thresholds);
        setPlans(p.map(n));
        setRep(r);
        setLayout({ trap: n(trapH), treat: n(treatH), ok: checkLayout(o.map(n), n(trapH), n(treatH)), by: cid > 0n ? `the challenger, sack #${cid}, when they sealed the dare` : rivalId > 0n ? `the rival, sack #${rivalId}, when they accepted the dare` : "the house (FHE random)" });
        setMsg("");
      } catch (e: any) { setErr(e?.shortMessage || e?.message || String(e)); }
    })();
  }, [id]);

  return (
    <div className="card stack">
      <div className="row between wrapflex">
        <h3>Sack #{id}</h3>
        {info && <span className="muted small">status {STATUS[info.status]} · guest <a className="mono" href={addrUrl(info.guest)} target="_blank" rel="noreferrer">{info.guest.slice(0, 10)}…</a></span>}
      </div>
      {info && info.status === 3 && <p>Crowned on-chain: <b>{NAMES[info.winnerSeat]}</b> (seat {info.winnerSeat}), verified with a KMS decryption proof via FHE.checkSignatures.</p>}
      {err && <div className="err">{err}</div>}
      {msg && (final ? <p className="muted">{msg}</p> : <div className="wait"><div className="spinner" />{msg}</div>)}
      {rep && info && (
        <>
          <div className={rep.ok && rep.winner === info.winnerSeat && layout?.ok !== false ? "reveal" : "err"}>
            <h2 className={rep.ok ? "ok" : "bad"}>{rep.ok && rep.winner === info.winnerSeat && layout?.ok !== false ? "Fair: replay matches the chain" : "Mismatch found"}</h2>
            <p className="muted small">Replayed all 16 draws in your browser with the published rules. Every event the contract recorded matches ({16 - rep.mismatches.length}/16), and the replayed winner is {NAMES[rep.winner]}; the on-chain crown says {NAMES[info.winnerSeat]}.</p>
            <p className="small">Final hauls: {rep.hauls.map((h, s) => `${NAMES[s]} ${h}`).join(" · ")} {rep.haulMismatches.length === 0 ? "(match the contract's encrypted hauls)" : `(MISMATCH for ${rep.haulMismatches.map((s) => NAMES[s]).join(", ")})`}</p>
            {layout && <p className="small">Hiding places, chosen by {layout.by}: Krampus in the guest's gift {layout.trap + 1}, the jackpot in gift {layout.treat + 1}. {layout.ok ? "The original draws match (Krampus 0, jackpot 15)." : "MISMATCH: the original draws don't match the hiding places."}</p>}
            {thresholds && <p className="small">Elf stop thresholds, hidden during the game: {[1, 2, 3].map((s) => `${NAMES[s]} ${thresholds[s]}`).join(" · ")}. Every elf reach/stay was re-derived from them and the chase rule (an elf behind the leader keeps reaching), and every elf bell plan was checked against the aim-at-the-leader rule ({rep.planMismatches.length === 0 ? "all ok" : `${rep.planMismatches.length} broken`}).</p>}
          </div>
          {(() => {
            // The story of the night, told from the replay: every bell that rang, where Krampus went, and what he did there.
            const at = (slot: number) => rep.steps.find((x) => x.slot === slot);
            const lines: string[] = [];
            if (layout) lines.push(`Krampus hid in the guest's gift ${layout.trap + 1} and the jackpot in gift ${layout.treat + 1} (${layout.by}).`);
            for (const st of rep.steps) {
              if (st.event === 3) lines.push(`Round ${st.round + 1}: ${NAMES[st.seat]} found the jackpot (+15).`);
              if (st.event === 5) lines.push(`Round ${st.round + 1}: ${NAMES[st.seat]} pulled Krampus with no bell left and lost the whole haul.`);
              if (st.event === 4) {
                if (st.replantedInto === undefined) { lines.push(`Round ${st.round + 1}: ${NAMES[st.seat]} pulled Krampus, rang the bell and threw him out.`); continue; }
                const tgt = at(st.replantedInto);
                if (st.replantedInto % 4 === 0) {
                  // An ambush: the same definition as bit r of the guest's private recap (set by the re-plant itself).
                  const fate = !tgt ? "" : tgt.event === 6 ? ", but the guest was by the fire" : tgt.event === 5 ? ", and the guest pulled him with no bell: haul gone" : tgt.event === 4 ? ", and the guest pulled him but rang the bell" : "";
                  lines.push(`Round ${st.round + 1}: ${NAMES[st.seat]} pulled Krampus, rang the bell and put him into the guest's round-${Math.floor(st.replantedInto / 4) + 1} gift (an ambush)${fate}.`);
                  continue;
                }
                const who = NAMES[st.replantedInto % 4];
                const fate = !tgt ? "" : tgt.event === 6 ? `, but ${who} was already by the fire: wasted` : tgt.event === 5 ? `, and ${who} pulled him with no bell: haul gone` : tgt.event === 4 ? `, and ${who} pulled him but rang a bell` : "";
                lines.push(`Round ${st.round + 1}: ${NAMES[st.seat]} pulled Krampus, rang the bell and slipped him into ${who}'s round-${Math.floor(st.replantedInto / 4) + 1} gift${fate}.`);
              }
            }
            const amb = [0, 1, 2, 3].filter((r) => rep.ambush & (1 << r));
            lines.push(amb.length === 0 ? "No elf's bell put Krampus into the guest's gifts (no ambush bits in the guest's recap)." : `Ambushes on the guest, the same bits as the guest's private recap: ${amb.map((r) => `round ${r + 1}${at(4 * r)?.event === 6 ? " (by the fire)" : ""}`).join(", ")}.`);
            lines.push(`${NAMES[rep.winner]} took the night with ${rep.hauls[rep.winner]}.`);
            return (
              <div className="card" style={{ background: "rgba(0,0,0,.18)" }}>
                <h3 style={{ marginTop: 0 }}>The story of the night</h3>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{lines.map((l, i) => <li key={i} style={{ margin: "3px 0" }}>{l}</li>)}</ul>
                <p className="tiny muted" style={{ margin: "8px 0 0" }}>Told from the decrypted history after the guest chose to reveal it. During the game none of this was visible to anyone, the guest included.</p>
              </div>
            );
          })()}
          <div className="tablewrap"><table className="t">
            <thead><tr><th>round</th><th>seat</th><th>draw r</th><th>gift</th><th>what happened</th><th>bell plan</th><th>haul after</th><th>check</th></tr></thead>
            <tbody>
              {rep.steps.map((s) => (
                <tr key={s.slot}>
                  <td>{s.round + 1}</td>
                  <td>{NAMES[s.seat]}</td>
                  <td className="mono">{s.draw}{s.draw !== rep.steps[s.slot].draw ? "" : ""}</td>
                  <td>{s.event === 6 ? <span className="muted">unopened</span> : giftOf(s.draw, s.round)}</td>
                  <td>{EVENT_NAMES[s.event]}{s.replantedInto !== undefined ? ` → slipped into ${NAMES[s.replantedInto % 4]}'s round-${Math.floor(s.replantedInto / 4) + 1} gift` : ""}</td>
                  <td className="mono">{plans[s.slot] >= 1 && plans[s.slot] <= 3 ? `${plans[s.slot]} ahead` : "out"}</td>
                  <td>{s.haulAfter}</td>
                  <td className={s.expected === s.event && !rep.planMismatches.includes(s.slot) ? "ok" : "bad"}>{s.expected !== s.event ? `expected ${EVENT_NAMES[s.expected]}` : rep.planMismatches.includes(s.slot) ? "plan breaks rule" : "ok"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="tiny muted">"draw r" is the live value of the slot when it was drawn (after any re-plant). Original draws are on-chain too. Rules: Krampus if r &lt; 2 + round; coal if r &lt; 6; small if r &lt; 11; big if r &lt; 15; jackpot at 15.</p>
        </>
      )}
    </div>
  );
}
