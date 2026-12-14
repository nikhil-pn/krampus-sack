"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ZamaSDK } from "@zama-fhe/sdk";
import { loadBurner, type Burner } from "@/lib/burner";
import { makeSdk } from "@/lib/sdk";
import { SACK_ADDRESS, addrUrl, sackAbi, txUrl } from "@/lib/chain";
import * as G from "@/lib/game";
import { Bell, Coal, Coins, Crown, Elf, Fire, Gift, Guest, Krampus, Lock, OpenGift } from "./Art";

const NAMES = ["You", "Holly", "Tinsel", "Grub"];
const GIFT_COLORS = ["#b3261e", "#1f6f43", "#6b4fa0", "#c2722d"];
type Phase = "boot" | "lobby" | "filling" | "choose" | "sending" | "peeking" | "reveal" | "opening" | "crowning" | "done";
type Tx = { label: string; hash: string; note: string };
type Choice = { reach: boolean; plan: 1 | 2 | 3 };

const choicesKey = (id: bigint) => `krampus-sack:choices:${SACK_ADDRESS}:${id}`;
const loadChoices = (id: bigint): Choice[] => { try { return JSON.parse(localStorage.getItem(choicesKey(id)) || "[]"); } catch { return []; } };
const saveChoices = (id: bigint, c: Choice[]) => localStorage.setItem(choicesKey(id), JSON.stringify(c));
const txKey = (id: bigint) => `krampus-sack:txs:${SACK_ADDRESS}:${id}`;
const loadTxs = (id: bigint): Tx[] => { try { return JSON.parse(localStorage.getItem(txKey(id)) || "[]"); } catch { return []; } };

function eventText(ev: number, plan?: number) {
  switch (ev) {
    case 0: return { title: "A lump of coal", sub: "+0. Better luck in the next round.", icon: <Coal size={72} /> };
    case 1: return { title: "A small gift", sub: "+2 cUSDT into your haul.", icon: <Coins size={72} n={2} /> };
    case 2: return { title: "A big gift", sub: "+5 cUSDT into your haul.", icon: <Coins size={72} n={4} /> };
    case 3: return { title: "THE JACKPOT", sub: "+15 cUSDT into your haul.", icon: <Coins size={72} n={5} /> };
    case 4: return { title: "Krampus! Your bell rang.", sub: `You slipped him into ${NAMES[plan ?? 1]}'s path. Nobody saw it. Your bell is spent.`, icon: <Krampus size={80} /> };
    case 5: return { title: "Krampus took your sack.", sub: "No bell left. Your haul is gone, and the table has no idea.", icon: <Krampus size={80} /> };
    case 6: return { title: "Warm by the fire", sub: "You stayed. +1 per round, and Krampus can't reach you.", icon: <Fire size={72} /> };
    default: return { title: "?", sub: "", icon: null };
  }
}
const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;
const BANTER = [
  "Holly rummages elbow-deep in the sack…",
  "Tinsel shakes a box next to his ear…",
  "Grub swears he heard chains rattling…",
  "The coprocessor is unwrapping gifts it cannot see…",
  "Somewhere in there, Krampus is waiting…",
  "Grub is counting his haul under the table…",
  "Holly pretends she didn't just ring a bell…",
  "Tinsel is very interested in your sack…",
];

export default function Game() {
  const [burner, setBurner] = useState<Burner | null>(null);
  const sdkRef = useRef<ZamaSDK | null>(null);
  const [phase, setPhase] = useState<Phase>("boot");
  const [bootMsg, setBootMsg] = useState("Lighting the candles…");
  const [balance, setBalance] = useState<string>("");
  const [bundleReady, setBundleReady] = useState(false);
  const [err, setErr] = useState<string>("");
  const [id, setId] = useState<bigint | null>(null);
  const [info, setInfo] = useState<G.GameInfo | null>(null);
  const [view, setView] = useState<G.GuestView | null>(null);
  const [handles, setHandles] = useState<string[]>([]);
  const [choice, setChoice] = useState<Choice>({ reach: true, plan: 1 });
  const [planTouched, setPlanTouched] = useState(false);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [lastEvent, setLastEvent] = useState<number | null>(null);
  const [lastPlan, setLastPlan] = useState<number>(1);
  const [waitStart, setWaitStart] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [stocking, setStocking] = useState<number | null>(null);
  const [stats, setStats] = useState<{ crowns: number; played: number } | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);

  const addTx = useCallback((gid: bigint, t: Tx) => {
    setTxs((prev) => { const next = [...prev, t]; localStorage.setItem(txKey(gid), JSON.stringify(next)); return next; });
  }, []);

  const refreshPublicHandles = useCallback(async (b: Burner, gid: bigint) => {
    const r = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "guestHandles", args: [gid] })) as unknown as any[];
    setHandles([r[0], r[1], r[3]]);
  }, []);

  const peek = useCallback(async (b: Burner, gid: bigint, roundsPlayed: number) => {
    const sdk = sdkRef.current!;
    const v = await G.decryptGuest(sdk, b, gid, roundsPlayed);
    setView(v);
    await refreshPublicHandles(b, gid);
    if (!planTouched && v.whisper >= 1) setChoice((c) => ({ ...c, plan: v.whisper as 1 | 2 | 3 }));
    return v;
  }, [planTouched, refreshPublicHandles]);

  // ---------------------------------------------------------------- boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = loadBurner();
        setBurner(b);
        const sdk = makeSdk(b);
        sdkRef.current = sdk;
        setBootMsg("Fetching a little Sepolia gas for your sleigh…");
        setBalance(await G.ensureFunds(b));
        setBundleReady(G.freeBundleReady(b.account.address));
        G.prepareBundle(sdk, b.account.address).then(() => !cancelled && setBundleReady(true)).catch(() => {});
        setStats(await G.readStats(b));
        const last = await G.lastGame(b);
        if (last > 0n) {
          const gi = await G.readGame(b, last);
          if (gi.status === 1 && G.hasBundleFor(b.account.address, last)) {
            setBootMsg("Resuming your sack…");
            setId(last); setInfo(gi); setTxs(loadTxs(last));
            await peek(b, last, gi.round);
            setPhase("choose");
            return;
          }
          if (gi.status === 2) {
            setId(last); setInfo(gi); setTxs(loadTxs(last));
            await peek(b, last, 4);
            setPhase("crowning");
            return;
          }
        }
        setPhase("lobby");
      } catch (e: any) {
        setErr(e?.shortMessage || e?.message || String(e));
        setPhase("lobby");
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (e: any, back: Phase) => { console.error(e); setErr(e?.shortMessage || e?.message || String(e)); setPhase(back); };

  // ---------------------------------------------------------------- actions
  async function onStart() {
    if (!burner) return;
    setErr(""); setPhase("filling"); setWaitStart(Date.now()); setStep(0);
    try {
      await G.ensureFunds(burner);
      await G.prepareBundle(sdkRef.current!, burner.account.address);
      setStep(1);
      const { id: gid, hash } = await G.startGame(sdkRef.current!, burner);
      setId(gid); setTxs([]); setView({ haul: 0, bell: true, active: true, whisper: 0, events: [null, null, null, null] });
      setChoice({ reach: true, plan: 1 }); setPlanTouched(false); setStocking(null); setLastEvent(null);
      addTx(gid, { label: "Fill the sack", hash, note: "16 gifts drawn with FHE.randEuint8(16). The chain stores 16 ciphertexts." });
      setInfo(await G.readGame(burner, gid));
      await refreshPublicHandles(burner, gid);
      setBundleReady(false);
      G.prepareBundle(sdkRef.current!, burner.account.address).then(() => setBundleReady(true)).catch(() => {});
      setPhase("choose");
    } catch (e) { fail(e, "lobby"); }
  }

  async function onPlay() {
    if (!burner || id === null || !info) return;
    setErr(""); setPhase("sending"); setWaitStart(Date.now()); setStep(0);
    const round = info.round;
    try {
      const hash = await G.playRound(burner, id, round, choice.reach, choice.plan);
      const cs = loadChoices(id); cs[round] = choice; saveChoices(id, cs);
      addTx(id, { label: `Round ${round + 1}`, hash, note: "Your move went in as 2 ciphertexts. You and 3 elves drew inside one transaction; no outcome is public." });
      setPhase("peeking"); setStep(1);
      const gi = await G.readGame(burner, id);
      setInfo(gi);
      const v = await peek(burner, id, gi.round);
      setLastEvent(v.events[round]); setLastPlan(choice.plan);
      setPhase("reveal");
    } catch (e) { fail(e, "choose"); }
  }

  async function onOpen() {
    if (!burner || id === null) return;
    setErr(""); setPhase("opening"); setWaitStart(Date.now()); setStep(0);
    try {
      const hash = await G.openSack(burner, id);
      addTx(id, { label: "Open the sack", hash, note: "Encrypted argmax over 4 hauls. Only the winning seat is made publicly decryptable. Your haul is paid as a confidential cUSDT transfer, ×3 if you won (picked under encryption)." });
      setInfo(await G.readGame(burner, id));
      await onCrown(true);
    } catch (e) { fail(e, "choose"); }
  }

  async function onCrown(chained = false) {
    if (!burner || id === null) return;
    if (!chained) { setErr(""); setWaitStart(Date.now()); }
    setPhase("crowning"); setStep(1);
    try {
      const { seat, hash } = await G.crownWinner(sdkRef.current!, burner, id);
      addTx(id, { label: `Crown: ${NAMES[seat]}`, hash, note: "KMS public-decryption proof of the winning seat, checked on-chain with FHE.checkSignatures." });
      setStep(2);
      setInfo(await G.readGame(burner, id));
      setStocking(await G.decryptStocking(sdkRef.current!, burner));
      setStats(await G.readStats(burner));
      setPhase("done");
    } catch (e) { fail(e, "crowning"); }
  }

  async function onReveal() {
    if (!burner || id === null) return;
    setErr(""); setWaitStart(Date.now());
    try {
      const hash = await G.revealSack(burner, id);
      addTx(id, { label: "Reveal the whole sack", hash, note: "You chose to make the full history public so anyone can replay it." });
      window.location.href = `/verify/${id}`;
    } catch (e) { fail(e, "done"); }
  }

  // ---------------------------------------------------------------- render helpers
  const round = info?.round ?? 0;
  const secs = Math.max(0, Math.round((now - waitStart) / 1000));
  const kOdds = 2 + Math.min(round, 3);
  const leader = view && view.whisper >= 1 ? view.whisper : 0;

  const Slot = ({ r, s }: { r: number; s: number }) => {
    const p = r * 4 + s;
    const drawn = info ? p < info.round * 4 : false;
    const current = info?.status === 1 && r === round && info.round < 4;
    if (drawn && s === 0) {
      const ev = view?.events[r];
      const icon = ev === 0 ? <Coal size={34} /> : ev === 1 ? <Coins size={34} n={2} /> : ev === 2 ? <Coins size={34} n={4} /> : ev === 3 ? <Coins size={34} n={5} /> : ev === 4 || ev === 5 ? <Krampus size={38} /> : ev === 6 ? <Fire size={32} /> : <OpenGift size={34} />;
      return <div className="slot mine" title="Your draw: only you can see this">{icon}<span className="seal"><Lock size={10} /> you</span></div>;
    }
    if (drawn) return <div className="slot secret" title="Opened in secret"><OpenGift size={34} color={GIFT_COLORS[s]} /><span className="seal"><Lock size={10} /> sealed</span></div>;
    return <div className={`slot ${current ? "now" : ""}`}><Gift size={36} color={GIFT_COLORS[(p * 7) % 4]} /></div>;
  };

  // ---------------------------------------------------------------- render
  return (
    <div className="grid">
      <div className="card">
        {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}

        {phase === "boot" && <div className="wait"><div className="spinner" /><div>{bootMsg}</div></div>}

        {phase === "lobby" && (
          <div className="stack">
            <div className="row between wrapflex">
              <h3>Take a seat at the table</h3>
              {stats && <span className="muted small">games {stats.played} · crowns {stats.crowns}</span>}
            </div>
            <p className="muted">
              You play against three elves. Four rounds, sixteen wrapped gifts, one Krampus hiding in the sack, and more
              of him every round. Everything in the sack, every elf decision and every haul is encrypted on-chain.
            </p>
            <div className="row wrapflex">
              <button className="btn big" onClick={onStart} disabled={!burner}>Fill a new sack</button>
              <span className="muted small">{bundleReady ? "Your 20 moves are sealed and ready." : "Sealing your 20 possible moves in the background (once per game)…"}</span>
            </div>
          </div>
        )}

        {(phase === "filling" || phase === "sending" || phase === "peeking" || phase === "opening" || (phase === "crowning" && waitStart > 0 && step > 0)) && (
          <div className="wait" style={{ marginBottom: 16 }}>
            <div className="spinner" />
            <div>
              <div className="small muted" style={{ marginBottom: 4, fontStyle: "italic" }}>{BANTER[Math.floor(secs / 5) % BANTER.length]}</div>
              <div><b>{phase === "filling" ? "Filling the sack" : phase === "sending" || phase === "peeking" ? `Round ${round + (phase === "sending" ? 1 : 0)}: hands in the sack` : "Opening the sack"}</b> <span className="muted small">{secs}s</span></div>
              <ul className="steps">
                {phase === "filling" && <>
                  <li className={step > 0 ? "done" : "now"}>Seal your 20 possible moves (encrypted in this browser, one proof)</li>
                  <li className={step > 0 ? "now" : ""}>Draw 16 gifts on-chain with FHE.randEuint8(16) on Sepolia</li>
                </>}
                {(phase === "sending" || phase === "peeking") && <>
                  <li className={step > 0 ? "done" : "now"}>Send your sealed move; you and 3 elves reach in (one transaction)</li>
                  <li className={step > 0 ? "now" : ""}>Peek at your gift: user-decrypt, only your key can read it</li>
                </>}
                {(phase === "opening" || phase === "crowning") && <>
                  <li className={step > 0 ? "done" : "now"}>Encrypted argmax over the hauls, confidential cUSDT payout (×3 if you won)</li>
                  <li className={step > 1 ? "done" : step > 0 ? "now" : ""}>Public-decrypt the winning seat, verify the KMS proof on-chain</li>
                </>}
              </ul>
            </div>
          </div>
        )}

        {info && id !== null && phase !== "lobby" && phase !== "boot" && (
          <>
            <div className="row between wrapflex" style={{ marginBottom: 12 }}>
              <h3>Sack #{id.toString()} <span className="muted small" style={{ fontFamily: "var(--font-body)", fontWeight: 400 }}>{info.status === 1 && info.round < 4 ? `round ${info.round + 1} of 4` : info.status === 1 ? "empty: open it" : info.status === 3 ? "crowned" : "opened"}</span></h3>
              <div className="odds">
                <span className="odd">Krampus <b>{kOdds}/16</b></span>
                <span className="odd">coal <b>{6 - kOdds}/16</b></span>
                <span className="odd">+2 <b>5/16</b></span>
                <span className="odd">+5 <b>4/16</b></span>
                <span className="odd">+15 <b>1/16</b></span>
              </div>
            </div>

            <div className="sack">
              <div />
              {NAMES.map((n) => <div key={n} className="hdr">{n}</div>)}
              {[0, 1, 2, 3].map((r) => (
                <FragmentRow key={r} r={r}>{[0, 1, 2, 3].map((s) => <Slot key={s} r={r} s={s} />)}</FragmentRow>
              ))}
            </div>

            <div className="seats">
              <div className="seat you">
                <Guest size={54} />
                <div className="name">You</div>
                <div className="haul">haul {view ? view.haul : "…"} · <Bell size={14} rung={view ? !view.bell : false} /></div>
                {view && !view.active && <div className="tiny muted">by the fire</div>}
              </div>
              {[1, 2, 3].map((s) => (
                <div key={s} className={`seat ${phase === "choose" && choice.reach && view?.bell && choice.plan === s && round + 0 < 4 ? "target" : ""}`}>
                  {leader === s && <span className="lantern">leading</span>}
                  <Elf size={54} hat={s - 1} />
                  <div className="name">{NAMES[s]}</div>
                  <div className="haul"><Lock size={10} /> haul hidden</div>
                </div>
              ))}
            </div>
            {leader > 0 && <p className="tiny muted" style={{ marginTop: 6 }}>Elf whisper: an encrypted argmax of the elves' hauls that only your key can read. {NAMES[leader]} is leading the elves. The elves aim Krampus at whoever leads the whole table, and that can be you.</p>}
          </>
        )}

        {phase === "choose" && info && info.round < 4 && view && (
          <div>
            <div className="controls">
              <button className={`choice ${choice.reach ? "on" : ""}`} onClick={() => setChoice({ ...choice, reach: true })} disabled={!view.active}>
                <div className="row"><Gift size={30} /><b>Reach in</b></div>
                <div className="small muted">Take the next gift. Krampus odds this round: {kOdds}/16.</div>
              </button>
              <button className={`choice ${!choice.reach ? "on" : ""}`} onClick={() => setChoice({ ...choice, reach: false })}>
                <div className="row"><Fire size={30} /><b>Stay by the fire</b></div>
                <div className="small muted">Bank your haul, +1 a round. Permanent. Nobody can tell you stayed.</div>
              </button>
            </div>
            <div className="card" style={{ marginTop: 12, background: "rgba(0,0,0,.18)" }}>
              <div className="row between wrapflex">
                <div className="row"><Bell size={22} rung={!view.bell} /><b>{view.bell ? "Bell plan" : "Your bell is spent"}</b></div>
                <span className="tiny muted">sealed with your move, used only if you pull Krampus</span>
              </div>
              <div className="small muted" style={{ margin: "6px 0 10px" }}>If Krampus grabs you, ring the bell and slip him into this elf's path:</div>
              <div className="pills">
                {[1, 2, 3].map((s) => (
                  <button key={s} className={`pill ${choice.plan === s ? "on" : ""}`} onClick={() => { setPlanTouched(true); setChoice({ ...choice, plan: s as 1 | 2 | 3 }); }}>
                    {NAMES[s]}{leader === s ? " (leading)" : ""}
                  </button>
                ))}
              </div>
            </div>
            <div className="row wrapflex" style={{ marginTop: 14 }}>
              <button className="btn big red" onClick={onPlay}>{choice.reach && view.active ? `Reach in (round ${info.round + 1})` : `Stay by the fire (round ${info.round + 1})`}</button>
              <span className="tiny muted">One Sepolia transaction. Your move is already encrypted.</span>
            </div>
          </div>
        )}

        {phase === "choose" && info && info.round >= 4 && (
          <div className="reveal" style={{ marginTop: 16 }}>
            <h2>The sack is empty</h2>
            <p className="muted">Open it: the contract finds the biggest haul under encryption and reveals only the winning seat. Your haul ({view?.haul ?? "?"}) is paid privately in cUSDT: ×3 if you won, as is if you didn't.</p>
            <button className="btn big" onClick={onOpen}>Open the sack</button>
          </div>
        )}

        {phase === "reveal" && lastEvent !== null && (() => {
          const t = eventText(lastEvent, lastPlan);
          return (
            <div className="reveal" style={{ marginTop: 16 }}>
              <div className={lastEvent === 4 || lastEvent === 5 ? "shake" : "pop"} style={{ display: "inline-block" }}>{t.icon}</div>
              <h2>{t.title}</h2>
              <p className="muted">{t.sub}</p>
              <p className="tiny muted"><Lock size={10} /> Only you can see this. The chain shows the same sealed box for every seat.</p>
              <button className="btn" onClick={() => setPhase("choose")}>{info && info.round >= 4 ? "To the empty sack" : "Next round"}</button>
            </div>
          );
        })()}

        {phase === "crowning" && step === 0 && (
          <div className="reveal" style={{ marginTop: 16 }}>
            <h2>The sack is open</h2>
            <p className="muted">The winning seat is publicly decryptable now. Fetch its KMS proof and crown the winner on-chain.</p>
            <button className="btn big" onClick={() => { setWaitStart(Date.now()); onCrown(); }}>Crown the winner</button>
          </div>
        )}

        {phase === "done" && info && (
          <div className="reveal" style={{ marginTop: 16 }}>
            <div className="pop" style={{ display: "inline-block" }}>{info.winnerSeat === 0 ? <Crown size={80} /> : <Elf size={80} hat={info.winnerSeat - 1} />}</div>
            <h2>{info.winnerSeat === 0 ? "You take the crown" : `${NAMES[info.winnerSeat]} wins the night`}</h2>
            <p className="muted">Only the winning seat was revealed. Nobody, not even the elves, knows the other hauls.</p>
            {stocking !== null && (
              <p><b>Your stocking: {stocking} cUSDT</b> <span className="muted small">(confidential ERC-7984 balance, decrypted only for you)</span></p>
            )}
            <div className="row wrapflex" style={{ justifyContent: "center", marginTop: 10 }}>
              <button className="btn" onClick={onStart}>Fill a new sack</button>
              <button className="btn ghost" onClick={onReveal}>Reveal and verify this sack</button>
            </div>
            <p className="tiny muted" style={{ marginTop: 10 }}>Revealing is optional. It publishes every draw, move and bell plan of this game so anyone can replay it.</p>
          </div>
        )}
      </div>

      {/* ------------------------------------------------ side: private vs public */}
      <aside className="stack">
        <div className="card split">
          <h4><Lock size={11} /> Your eyes only</h4>
          <div className="kv">
            <span className="muted">haul</span><span className="v">{view ? `${view.haul} cUSDT` : "…"}</span>
            <span className="muted">bell</span><span className="v">{view ? (view.bell ? "ready" : "spent") : "…"}</span>
            <span className="muted">status</span><span className="v">{view ? (view.active ? "reaching" : "by the fire") : "…"}</span>
            <span className="muted">leading elf</span><span className="v">{leader ? NAMES[leader] : "…"}</span>
            {stocking !== null && <><span className="muted">stocking</span><span className="v">{stocking} cUSDT</span></>}
          </div>
        </div>
        <div className="card split">
          <h4>What the chain sees</h4>
          <div className="kv">
            <span className="muted">your haul</span><span className="v mono cipher">{handles[0] ? short(handles[0]) : "…"}</span>
            <span className="muted">your bell</span><span className="v mono cipher">{handles[1] ? short(handles[1]) : "…"}</span>
            <span className="muted">elf whisper</span><span className="v mono cipher">{handles[2] && !/^0x0+$/.test(handles[2]) ? short(handles[2]) : "…"}</span>
            <span className="muted">elf hauls</span><span className="v mono cipher">3 ciphertexts</span>
            <span className="muted">who stayed</span><span className="v mono cipher">encrypted</span>
          </div>
          <p className="tiny muted" style={{ marginTop: 8 }}>Handles are pointers to FHE ciphertexts. The contract's ACL lets only your key decrypt yours.</p>
        </div>
        <div className="card">
          <h4 className="muted" style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "0 0 6px" }}>Transactions</h4>
          {txs.length === 0 ? <p className="tiny muted">Nothing yet.</p> : (
            <ul className="log">
              {txs.map((t) => (
                <li key={t.hash}><a href={txUrl(t.hash)} target="_blank" rel="noreferrer"><b>{t.label}</b></a><div className="tiny muted">{t.note}</div></li>
              ))}
            </ul>
          )}
          {burner && (
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Burner wallet <a href={addrUrl(burner.account.address)} target="_blank" rel="noreferrer" className="mono">{short(burner.account.address)}</a>
              {balance ? ` · ${Number(balance).toFixed(4)} SepETH` : ""} · lives in this browser only.
              {id !== null && <> · <Link href={`/verify/${id}`}>verify page</Link></>}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

function FragmentRow({ r, children }: { r: number; children: React.ReactNode }) {
  return (
    <>
      <div className="rlabel">Round {r + 1}</div>
      {children}
    </>
  );
}
