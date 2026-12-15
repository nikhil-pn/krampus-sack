"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { loadBurner, type Burner } from "@/lib/burner";
import { makeSdk } from "@/lib/sdk";
import { DUEL_PRIZE, DUEL_STATE, STATUS, addrUrl, challengerWon, txUrl, wasTie } from "@/lib/chain";
import * as G from "@/lib/game";
import { Lock } from "./Art";

const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;

function Side({ label, id, info, won }: { label: string; id: bigint; info: G.GameInfo | null; won: boolean | null }) {
  return (
    <div className={`card ${won ? "duel-invite" : ""}`}>
      <div className="row between"><b>{label}</b>{won && <span className="badge">winner</span>}</div>
      <h3 style={{ marginTop: 6 }}>Sack #{id.toString()}</h3>
      {info ? (
        <div className="kv small">
          <span className="muted">guest</span><a className="mono v" href={addrUrl(info.guest)} target="_blank" rel="noreferrer">{short(info.guest)}</a>
          <span className="muted">progress</span><span className="v">{info.status === 1 ? (info.round < 4 ? `round ${info.round + 1} of 4` : "sack empty") : STATUS[info.status]}</span>
          <span className="muted">haul</span><span className="v mono cipher"><Lock size={10} /> ciphertext</span>
        </div>
      ) : <p className="muted small">…</p>}
      {info?.sackRevealed && <Link className="small" href={`/verify/${id}`}>Verify this sack</Link>}
    </div>
  );
}

export default function Duel({ id }: { id: string }) {
  const [b, setB] = useState<Burner | null>(null);
  const [d, setD] = useState<G.DuelView | null>(null);
  const [ci, setCi] = useState<G.GameInfo | null>(null);
  const [ri, setRi] = useState<G.GameInfo | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [tx, setTx] = useState("");

  const load = useCallback(async (burner: Burner) => {
    const dv = await G.readDuel(burner, BigInt(id));
    setD(dv);
    setCi(await G.readGame(burner, dv.challengeId));
    setRi(dv.rivalId > 0n ? await G.readGame(burner, dv.rivalId) : null);
  }, [id]);

  useEffect(() => {
    const burner = loadBurner();
    setB(burner);
    load(burner).catch((e) => setErr(e?.shortMessage || e?.message || String(e)));
    const t = setInterval(() => load(burner).catch(() => {}), 15_000);
    return () => clearInterval(t);
  }, [load]);

  async function settle() {
    if (!b || !d) return;
    setErr(""); setBusy("Fetching the KMS proof of the outcome and settling on-chain…");
    try {
      await G.ensureFunds(b);
      const { hash } = await G.settleDuel(makeSdk(b), b, d.challengeId);
      setTx(hash);
      await load(b);
    } catch (e: any) { setErr(e?.shortMessage || e?.message || String(e)); }
    setBusy("");
  }

  const settled = d?.state === 3;
  const winner = settled && d ? (challengerWon(d.outcome) ? "challenger" : "rival") : null;
  const tie = settled && d ? wasTie(d.outcome) : false;

  return (
    <div className="stack">
      {err && <div className="err">{err}</div>}
      {!d ? <div className="wait"><div className="spinner" />Reading the duel from Sepolia…</div> : ci?.status === 0 ? <p>No such sack.</p> : (
        <>
          <div className="duelboard">
            <Side label="Challenger" id={d.challengeId} info={ci} won={winner === null ? null : winner === "challenger"} />
            <div className="vs">vs</div>
            {d.rivalId > 0n ? <Side label="Rival" id={d.rivalId} info={ri} won={winner === null ? null : winner === "rival"} /> : (
              <div className="card">
                <b>Rival</b>
                <h3 style={{ marginTop: 6 }}>Open seat</h3>
                {ci?.sackRevealed ? <p className="muted small">This sack was revealed, so it can no longer be duelled.</p> : !d.offered ? <p className="muted small">Not offered as a duel yet. Only the sack's own player can offer it (nobody can be dragged into a duel).</p> : (
                  <>
                    <p className="muted small">Play this sack with Krampus and the jackpot where the challenger hid them. Neither of you will see the other's haul.</p>
                    <Link className="btn" href={`/?duel=${d.challengeId}`}>Accept the duel</Link>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <h3>Duel status: {DUEL_STATE[d.state]}</h3>
            {d.state === 0 && d.offered && <p className="muted small">Waiting for someone to accept. Share <span className="mono">{typeof window !== "undefined" ? window.location.origin : ""}/?duel={d.challengeId.toString()}</span>.</p>}
            {d.state === 1 && <p className="muted small">Both players share the same 12 encrypted elf gifts and the same three elves; the rival's own four gifts carry the challenger's sealed hiding places. When both sacks are open, the contract compares the two hauls with FHE.gt / FHE.lt and makes only the outcome publicly decryptable; equal hauls go to Krampus's coin, an FHE random bit. A duel not finished within an hour of the accept can be voided by anyone.</p>}
            {d.state === 4 && <p className="muted small">Voided: it wasn't finished within an hour of the accept. If exactly one sack had been opened, that side took the prize by forfeit (see the DuelForfeited event); otherwise nobody did. Both sacks can be revealed.</p>}
            {d.state === 2 && (
              <>
                <p className="muted small">Both sacks are open and the encrypted comparison is ready. Anyone can fetch its KMS proof and settle the duel; the contract checks the proof with FHE.checkSignatures.</p>
                <button className="btn" onClick={settle} disabled={!!busy}>Settle the duel</button>
              </>
            )}
            {settled && (
              <p>
                <b>{tie ? `A tie: the same haul on the same elves. Krampus's coin went to sack #${(winner === "challenger" ? d.challengeId : d.rivalId).toString()} (+${DUEL_PRIZE} cUSDT).` : `Sack #${(winner === "challenger" ? d.challengeId : d.rivalId).toString()} won the duel (+${DUEL_PRIZE} cUSDT).`}</b>{" "}
                <span className="muted small">Verified on-chain with a KMS decryption proof. Neither haul was ever revealed; each player can now choose to reveal and replay their own sack.</span>
              </p>
            )}
            {busy && <div className="wait"><div className="spinner" />{busy}</div>}
            {tx && <p className="small"><a href={txUrl(tx)} target="_blank" rel="noreferrer">Settlement transaction</a></p>}
          </div>

          <div className="card">
            <h3>What is public and what isn't</h3>
            <table className="t small">
              <tbody>
                <tr><td>The 12 elf gifts both games share</td><td><Lock size={10} /> encrypted, the same ciphertexts in both games</td></tr>
                <tr><td>Where the challenger hid the rival's Krampus and jackpot</td><td><Lock size={10} /> encrypted; the challenger can read it, the rival only after opening their sack</td></tr>
                <tr><td>Each player's haul, moves and bell plans</td><td><Lock size={10} /> encrypted, readable only by that player</td></tr>
                <tr><td>The elves' stop thresholds</td><td><Lock size={10} /> encrypted, identical in both games</td></tr>
                <tr><td>Who won the duel (and whether it was a tie)</td><td>public once both sacks are open (FHE comparison + KMS proof)</td></tr>
                <tr><td>Who beat their elves</td><td>public per game (the crown)</td></tr>
              </tbody>
            </table>
            <p className="tiny muted">Revealing either sack is locked until the duel is settled, because both games share the same sealed elf gifts and draws.</p>
          </div>
        </>
      )}
    </div>
  );
}
