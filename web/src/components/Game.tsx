"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ZamaSDK } from "@zama-fhe/sdk";
import { loadBurner, type Burner } from "@/lib/burner";
import { makeSdk } from "@/lib/sdk";
import { DUEL_PRIZE, DUEL_PRIZES_PER_DAY, DUEL_WINDOW, SACK_ADDRESS, addrUrl, challengerWon, sackAbi, txUrl, wasTie } from "@/lib/chain";
import * as C from "@/lib/chain";
import * as G from "@/lib/game";
import OpenDares from "./OpenDares";
import * as Sfx from "@/lib/sfx";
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
    case 1: return { title: "A small gift", sub: "+2 into your haul.", icon: <Coins size={72} n={2} /> };
    case 2: return { title: "A big gift", sub: "+5 into your haul.", icon: <Coins size={72} n={4} /> };
    case 3: return { title: "THE JACKPOT", sub: "+15 into your haul.", icon: <Coins size={72} n={5} /> };
    case 4: return { title: "Krampus! Your bell rang.", sub: `You slipped him into ${NAMES[plan ?? 1]}'s path. Nobody saw it. Your bell is spent.`, icon: <Krampus size={80} /> };
    case 5: return { title: "Krampus took your sack.", sub: "No bell left. Your haul is gone, and the table has no idea.", icon: <Krampus size={80} /> };
    case 6: return { title: "Warm by the fire", sub: "You stayed. +1 per round, and Krampus can't reach you.", icon: <Fire size={72} /> };
    default: return { title: "?", sub: "", icon: null };
  }
}
const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;
type Invite = { id: bigint; guest: string; ok: boolean; reason: string };
/** A random pair of hiding places, trap != treat (rounds 0..3). */
const randomLayout = (): G.Layout => { const t = Math.floor(Math.random() * 4); return { trap: t, treat: (t + 1 + Math.floor(Math.random() * 3)) % 4 }; };

/** Can this player accept the dare on sack `cid`? `last` is their own last game (already its rival = resume, not an invite). */
async function checkInvite(b: Burner, cid: bigint, last: bigint): Promise<Invite> {
  const [gi, d] = await Promise.all([G.readGame(b, cid), G.readDuel(b, cid)]);
  const me = b.account.address.toLowerCase();
  const q = cid.toString();
  const resume = d.rivalId > 0n && d.rivalId === last;
  let reason = "";
  if (gi.status === 0) reason = `sack #${q} does not exist`;
  else if (resume) reason = "";
  else if (gi.guest.toLowerCase() === me) reason = "that is your own sack: send the link to a friend";
  else if (d.mine === "rival") reason = `sack #${q} is itself a duel rival and can't be duelled again`;
  else if (d.rivalId > 0n) reason = `sack #${q} already has a rival`;
  else if (d.state === 5) reason = `the dare on sack #${q} was cancelled: its player is playing it alone`;
  else if (gi.sackRevealed) reason = `sack #${q} was revealed, so its gifts are public`;
  else if (!d.offered) reason = `sack #${q} hasn't been offered as a dare: ask your friend to press "Seal the dare and copy link"`;
  return { id: cid, guest: gi.guest, ok: reason === "" && !resume, reason };
}

/** Duel outcome from this player's side. outcome: 0 challenger won, 1 tie → coin to the challenger, 2 rival won, 3 tie → coin to the rival. */
function duelVerdict(d: G.DuelView, mine?: G.GameInfo | null, other?: G.GameInfo | null) {
  const mineOpen = mine ? mine.status >= 2 : undefined, otherOpen = other ? other.status >= 2 : undefined;
  const cap = `(at most ${DUEL_PRIZES_PER_DAY} dare prizes a day per player)`;
  if (d.state === 4) {
    // voidDuel pays a forfeit only if the side that didn't open had played at least one round.
    if (mineOpen && otherOpen === false && (other?.round ?? 0) > 0) return { title: `You won the dare by forfeit (+${DUEL_PRIZE} cUSDT)`, sub: `Your rival started their sack but didn't open it within 6 hours of the accept, so the void paid the prize to you ${cap}. Both sacks can now be revealed.` };
    if (otherOpen && mineOpen === false && (mine?.round ?? 0) > 0) return { title: "Your rival won the dare by forfeit", sub: "Your sack wasn't opened within 6 hours of the accept, so the void paid the prize to the side that finished." };
    if (mineOpen !== otherOpen) return { title: "The dare was called off", sub: "One side never played a round within 6 hours of the accept, so the void called the dare off: no winner, no prize. Both sacks can now be revealed." };
    return { title: "The dare was voided", sub: "Neither sack was opened within 6 hours of the accept, so nobody took the prize. Both sacks can now be revealed." };
  }
  const won = challengerWon(d.outcome) === (d.mine === "challenger");
  if (wasTie(d.outcome)) return won
    ? { title: `You won the dare on Krampus's coin (+${DUEL_PRIZE} cUSDT)`, sub: `Your hauls were equal (the outcome says "tie", so each of you now knows the other's haul matched theirs, and nothing more). Krampus's encrypted coin (FHE.randEbool, drawn when the dare was judged) gave the prize to you ${cap}.` }
    : { title: "Your rival won the dare on Krampus's coin", sub: "Your hauls were equal (the outcome says \"tie\", so each of you now knows the other's haul matched theirs, and nothing more). Krampus's encrypted coin (FHE.randEbool, drawn when the dare was judged) gave the prize to your rival." };
  return won
    ? { title: `You won the dare (+${DUEL_PRIZE} cUSDT)`, sub: `Your haul beat your rival's: the same elves and elf gifts, each of you against the hiding places the other chose. Paid confidentially ${cap}. Neither haul was ever revealed.` }
    : { title: "Your rival won the dare", sub: "Their haul beat yours: the same elves and elf gifts, each of you against the hiding places the other chose. Only the outcome is public; your haul stays yours." };
}
/** The recap's ambush bit for round r, told the same way as the verify page's story. */
function ambushLine(r: number, ev: number | null | undefined) {
  const base = `Round ${r + 1}: an elf's bell put Krampus into your round-${r + 1} gift`;
  return ev === 6 ? `${base}, but you were by the fire.` : ev === 4 ? `${base}; your bell slipped him on.` : ev === 5 ? `${base}, and he took your haul.` : `${base}.`;
}
/** Where Krampus and the jackpot hide among the other player's four gifts. */
function HidePicker({ value, onChange, disabled, compact }: { value: G.Layout; onChange: (l: G.Layout) => void; disabled?: boolean; compact?: boolean }) {
  return (
    <div className={`dare-pick ${compact ? "compact" : ""}`}>
      <div className="row wrapflex"><span className="small">Krampus hides in their gift</span>
        {[0, 1, 2, 3].map((r) => <button key={r} className={`pick k ${value.trap === r ? "on" : ""}`} onClick={() => onChange({ trap: r, treat: value.treat === r ? (r + 1) % 4 : value.treat })} disabled={disabled}>{r + 1}</button>)}
      </div>
      <div className="row wrapflex"><span className="small">The jackpot hides in gift</span>
        {[0, 1, 2, 3].map((r) => <button key={r} className={`pick j ${value.treat === r ? "on" : ""}`} onClick={() => onChange({ treat: r, trap: value.trap === r ? (r + 1) % 4 : value.trap })} disabled={disabled}>{r + 1}</button>)}
      </div>
    </div>
  );
}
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
  const [invite, setInvite] = useState<Invite | null>(null);
  const [duel, setDuel] = useState<G.DuelView | null>(null);
  const [rivalInfo, setRivalInfo] = useState<G.GameInfo | null>(null);
  const [pastDuel, setPastDuel] = useState<G.DuelView | null>(null);
  /** Your last sack after a reload when it is crowned but not revealed yet: it can still be revealed from the lobby. */
  const [lastSack, setLastSack] = useState<{ id: bigint; duelOpen: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [offering, setOffering] = useState<"" | "encrypting" | "sealing">("");
  const [offerStart, setOfferStart] = useState(0);
  /** One set of dare controls in the DOM: inline under the moves on a narrow screen, in the side card otherwise. */
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [dare, setDare] = useState<G.Layout>(randomLayout);
  /** What this player sealed for the other one: the challenger's dare, or the rival's hiding places in the challenger's sack. */
  const [sealedDare, setSealedDare] = useState<G.Layout | null>(null);
  /** The rival's pick before accepting: where Krampus and the jackpot hide in the challenger's sack. */
  const [rivalPick, setRivalPick] = useState<G.Layout>(randomLayout);
  const [fillDuel, setFillDuel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const prevDuelState = useRef<number | null>(null);
  const [recap, setRecap] = useState<G.Recap | null>(null);
  const [muted, setMutedState] = useState(false);
  useEffect(() => setMutedState(Sfx.isMuted()), []);
  const settling = useRef(false);
  const waitShown = useRef(false);
  const revealShown = useRef<number>(-1);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);

  // A dare link (/?duel=N) is about the table, not the hero: go straight to it while the burner boots.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("duel")) document.getElementById("table")?.scrollIntoView({ block: "start" });
  }, []);
  // ...then to the "You have been dared" card as soon as it is there (also after a lobby Accept).
  const inviteRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (phase === "lobby" && invite?.ok) inviteRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase, invite?.ok, invite?.id]);
  // A reload mid-game (or on the crown) resumes on the table, not the hero.
  const booted = useRef(false);
  useEffect(() => {
    if (phase === "boot" || booted.current) return;
    booted.current = true;
    if (phase !== "lobby") document.getElementById("table")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase]);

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
    // The whisper is only a hint: aiming the bell is the player's call (the leader may already be by the fire).
    return v;
  }, [planTouched, refreshPublicHandles]);

  const refreshDuel = useCallback(async (b: Burner, gid: bigint) => {
    const d = await G.readDuel(b, gid);
    const inDuel = d.rivalId > 0n;
    setDuel(d);
    if (inDuel) {
      const other = d.mine === "challenger" ? d.rivalId : d.challengeId;
      setRivalInfo(await G.readGame(b, other));
    } else setRivalInfo(null);
    return d;
  }, []);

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
        // A duel link: /?duel=<challenger's game id>
        const q = new URLSearchParams(window.location.search).get("duel");
        let inviteOk = false;
        if (q && /^\d+$/.test(q) && BigInt(q) > 0n) {
          const inv = await checkInvite(b, BigInt(q), last);
          inviteOk = inv.ok;
          setInvite(inv);
        }
        if (last > 0n && !inviteOk) {
          const gi = await G.readGame(b, last);
          if (gi.status === 1 && G.hasBundleFor(b.account.address, last)) {
            setBootMsg("Resuming your sack…");
            setId(last); setInfo(gi); setTxs(loadTxs(last));
            await peek(b, last, gi.round);
            await refreshDuel(b, last);
            setPhase("choose");
            return;
          }
          if (gi.status === 2) {
            setId(last); setInfo(gi); setTxs(loadTxs(last));
            await peek(b, last, 4);
            await refreshDuel(b, last);
            setPhase("crowning");
            return;
          }
          const d = await G.readDuel(b, last);
          if (d.rivalId > 0n) setPastDuel(d);
          // revealSack: only the guest, only once crowned, and not while the duel is live or judged.
          if (gi.status === 3 && !gi.sackRevealed && gi.guest.toLowerCase() === b.account.address.toLowerCase())
            setLastSack({ id: last, duelOpen: d.rivalId > 0n && (d.state === 1 || d.state === 2) });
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
  async function onStart(duelOf: bigint = 0n, layout?: G.Layout) {
    if (!burner) return;
    setErr(""); setPhase("filling"); setWaitStart(Date.now()); setStep(0); setFillDuel(duelOf > 0n);
    try {
      await G.ensureFunds(burner);
      await G.prepareBundle(sdkRef.current!, burner.account.address);
      setStep(1);
      const { id: gid, hash } = await G.startGame(sdkRef.current!, burner, duelOf, layout, setStep);
      setId(gid); setTxs([]); setView({ haul: 0, bell: true, active: true, whisper: 0, events: [null, null, null, null] });
      setChoice({ reach: true, plan: 1 }); setPlanTouched(false); setStocking(null); setLastEvent(null); setPastDuel(null); setRecap(null); setSealedDare(duelOf > 0n && layout ? layout : null);
      addTx(gid, duelOf > 0n && layout
        ? { label: `Accept the dare on sack #${duelOf}: Krampus in their gift ${layout.trap + 1}, jackpot in gift ${layout.treat + 1}`, hash, note: "Your sack reuses the challenger's 12 encrypted elf gifts, elf temperaments and other draws, with Krampus and the jackpot where they sealed them. In the same transaction your two encrypted hiding places rewrote their four gifts. Neither of you can read the other's layout." }
        : { label: "Fill the sack", hash, note: "16 gifts drawn with FHE.randEuint8(16); Krampus and the jackpot hidden among your 4 by an oblivious FHE write. The chain stores only ciphertexts." });
      if (duelOf > 0n) { setInvite(null); window.history.replaceState(null, "", "/"); }
      await refreshDuel(burner, gid);
      setInfo(await G.readGame(burner, gid));
      await refreshPublicHandles(burner, gid);
      setBundleReady(false);
      G.prepareBundle(sdkRef.current!, burner.account.address).then(() => setBundleReady(true)).catch(() => {});
      setPhase("choose");
    } catch (e) { fail(e, "lobby"); }
  }

  /** A lobby Accept: show the invite card, where the rival picks their hiding places before accepting. */
  async function pickDare(cid: bigint) {
    if (!burner) return;
    setErr("");
    try {
      const inv = await checkInvite(burner, cid, await G.lastGame(burner));
      setInvite(inv);
      setRivalPick(randomLayout());
      if (inv.ok) window.history.replaceState(null, "", `/?duel=${cid}`);
    } catch (e: any) { setErr(e?.shortMessage || e?.message || String(e)); }
  }

  async function onPlay() {
    if (!burner || id === null || !info || offering || waiting || cancelling) return;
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
    } catch (e) {
      // The tx may have landed even though we stopped waiting (RPC timeout). Re-read the round so a
      // retry uses the next round's sealed handles instead of resubmitting this round's.
      try {
        const gi = await G.readGame(burner, id);
        setInfo(gi);
        if (gi.round > round) {
          const cs = loadChoices(id); cs[round] = choice; saveChoices(id, cs);
          const v = await peek(burner, id, gi.round);
          setLastEvent(v.events[round]); setLastPlan(choice.plan); setErr("");
          setPhase("reveal");
          return;
        }
      } catch {}
      fail(e, "choose");
    }
  }

  async function onOpen() {
    if (!burner || id === null) return;
    setErr(""); setPhase("opening"); setWaitStart(Date.now()); setStep(0);
    try {
      const hash = await G.openSack(burner, id);
      addTx(id, { label: "Open the sack", hash, note: "Encrypted argmax over 4 hauls. Only the winning seat is made publicly decryptable. A solo sack pays the haul as a confidential cUSDT transfer (×3 if you won); a duelled sack pays only through the duel." });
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
      await refreshDuel(burner, id);
      setPhase("done");
      G.decryptRecap(sdkRef.current!, burner, id).then(setRecap).catch((e) => console.warn("recap", e));
    } catch (e) { fail(e, "crowning"); }
  }

  async function onReveal(gid: bigint | null = id) {
    if (!burner || gid === null || revealing) return;
    const back: Phase = phase === "lobby" ? "lobby" : "done";
    setErr(""); setWaitStart(Date.now()); setRevealing(true);
    try {
      const hash = await G.revealSack(burner, gid);
      addTx(gid, { label: "Reveal the whole sack", hash, note: "You chose to make the full history public so anyone can replay it." });
      window.location.href = `/verify/${gid}`;
    } catch (e) { setRevealing(false); fail(e, back); }
  }

  async function onSettleDuel(d: G.DuelView) {
    if (!burner || id === null || settling.current) return;
    settling.current = true;
    try {
      const { outcome, hash } = await G.settleDuel(sdkRef.current!, burner, d.challengeId);
      addTx(id, { label: `Duel settled: ${["challenger won", "tie, coin to the challenger", "rival won", "tie, coin to the rival"][outcome] ?? outcome}`, hash, note: "KMS proof of the encrypted haul comparison, checked on-chain. Only the outcome is public." });
      setStocking(await G.decryptStocking(sdkRef.current!, burner));
    } catch (e) {
      console.warn("settle", e); // the rival's browser may have settled first
    } finally {
      settling.current = false;
      await refreshDuel(burner, id);
    }
  }

  useEffect(() => { if (!["filling", "sending", "peeking", "opening", "crowning"].includes(phase)) waitShown.current = false; }, [phase]);

  // Sound: the decrypted gift when a round is revealed, a fanfare or a sigh at the crown, a chime on a won duel.
  useEffect(() => { if (phase === "reveal" && lastEvent !== null) Sfx.forEvent(lastEvent); }, [phase, lastEvent]);
  useEffect(() => { if (phase === "done" && info?.status === 3) (info.winnerSeat === 0 ? Sfx.fanfare : Sfx.sad)(); }, [phase, info?.status, info?.winnerSeat]);
  useEffect(() => {
    if (duel?.state === 3 && phase === "done") (C.challengerWon(duel.outcome) === (duel.mine === "challenger") ? Sfx.jackpot : Sfx.sad)();
  }, [duel?.state, duel?.outcome, phase]);
  // The dare prize lands at settle, which the other player's browser may have sent: re-read the stocking then.
  useEffect(() => {
    if (!burner || !sdkRef.current || phase !== "done" || (duel?.state !== 3 && duel?.state !== 4)) return;
    G.decryptStocking(sdkRef.current, burner).then(setStocking).catch(() => {});
  }, [burner, phase, duel?.state]);

  // While a duel is unresolved after our game, poll; settle it as soon as it is judged.
  useEffect(() => {
    if (!burner || id === null || !duel || duel.rivalId === 0n || duel.state >= 3) return;
    const settleNow = duel.state === 2 && phase === "done";
    if (settleNow) onSettleDuel(duel);
    const t = setInterval(() => { if (settleNow) onSettleDuel(duel); else refreshDuel(burner, id).catch(() => {}); }, 12_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burner, id, duel?.state, duel?.rivalId, phase]);

  const challengeLink = id !== null ? `${typeof window !== "undefined" ? window.location.origin : ""}/?duel=${id}` : "";
  // A dare is sealed before round 1 (the contract refuses later), so nobody offers only the sacks that went well.
  const canChallenge = !!duel && duel.mine === "challenger" && !duel.offered && duel.rivalId === 0n && !!info && !info.sackRevealed && info.status === 1 && info.round === 0;
  // v7: a sealed dare waits for its rival (playRound reverts WaitingForRival) until they accept or you cancel.
  const waiting = G.isWaiting(duel) && duel?.mine === "challenger";
  const duelOpen = !!duel && duel.rivalId > 0n && (duel.state === 1 || duel.state === 2);
  const rivalStart = duel ? (duel.mine === "challenger" ? rivalInfo?.startedAt : info?.startedAt) : undefined;
  const canVoid = !!duel && duel.state === 1 && !!rivalStart && now / 1000 > rivalStart + DUEL_WINDOW;

  // While the dare waits, poll every 6 s for the accept.
  useEffect(() => {
    if (!burner || id === null || !waiting) return;
    const t = setInterval(() => refreshDuel(burner, id).catch(() => {}), 6_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burner, id, waiting]);
  // The accept moment: a bell when your waiting dare turns live.
  useEffect(() => {
    const st = duel && duel.mine === "challenger" ? duel.state : null;
    if (prevDuelState.current === 0 && st === 1) Sfx.bell();
    prevDuelState.current = st;
  }, [duel?.state, duel?.mine]);

  async function onCancelDare() {
    if (!burner || id === null || cancelling || !waiting) return;
    setErr(""); setCancelling(true);
    try {
      const hash = await G.cancelDuel(burner, id);
      addTx(id, { label: "Cancel the dare", hash, note: "Nobody had accepted. Your sack is a solo game again, with the house's hiding places that nobody has seen, and pays as usual." });
    } catch (e) {
      console.warn("cancel", e);
      const d = await refreshDuel(burner, id).catch(() => null);
      setErr(d && d.state === 1 ? "Too late to cancel: a rival just accepted. Your sack is sealed, play on." : "Cancelling the dare failed. Try again in a moment.");
    }
    await refreshDuel(burner, id).catch(() => {});
    setCancelling(false);
  }
  // Sealing a dare is an on-chain opt-in (nobody can drag your sack into a duel): your two hiding places are
  // encrypted in the browser (one input proof), then sent in one transaction. Nobody but you can read them.
  async function copyChallenge() {
    if (!burner || id === null || !duel || offering) return;
    if (!duel.offered) {
      setOffering("encrypting"); setOfferStart(Date.now());
      try {
        const t = setTimeout(() => setOffering("sealing"), 9000);
        const hash = await G.offerDuel(sdkRef.current!, burner, id, dare.trap, dare.treat);
        clearTimeout(t);
        addTx(id, { label: `Seal the dare: Krampus in their gift ${dare.trap + 1}, jackpot in gift ${dare.treat + 1}`, hash, note: "Two euint8 ciphertexts with one input proof. Only you can read them; your rival learns them when their own sack is open. Your sack now waits until a rival accepts and hides Krampus and the jackpot in it." });
        setSealedDare(dare);
        await refreshDuel(burner, id);
      } catch (e) {
        console.warn("offer", e);
        setErr("Sealing the dare failed. Try again in a moment.");
        setOffering("");
        return;
      }
      setOffering("");
    }
    try { await navigator.clipboard.writeText(challengeLink); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }

  // What this player sealed for the other one, after a reload: the challenger's dare, or the rival's hiding places
  // in the challenger's sack (each side is always allowed to decrypt its own).
  useEffect(() => {
    if (!burner || !sdkRef.current || !duel || sealedDare) return;
    if (duel.mine === "challenger" ? !duel.offered : duel.rivalId === 0n) return;
    G.decryptMySeal(sdkRef.current, burner, duel).then(setSealedDare).catch(() => {});
  }, [burner, duel?.offered, duel?.challengeId, duel?.mine, duel?.rivalId, sealedDare]);

  const offerLabel = offering === "encrypting" ? "Encrypting your hiding places…" : offering === "sealing" ? "Sealing the dare…" : copied ? "Copied" : duel?.offered ? "Copy link" : "Seal the dare and copy link";
  const darePicker = (compact: boolean) => duel?.offered ? (
    <p className={compact ? "tiny muted" : "small muted"} style={{ margin: "0 0 8px" }}>
      {sealedDare ? <>Dare sealed: Krampus in their gift <b>{sealedDare.trap + 1}</b>, the jackpot in gift <b>{sealedDare.treat + 1}</b>. Only you can read this until their sack is open.</> : "Dare sealed. Send the link."}
    </p>
  ) : <>
    <HidePicker value={dare} onChange={setDare} disabled={!!offering} compact={compact} />
    {offering && (
      <div className="wait small" style={{ marginBottom: 10 }}><div className="spinner" />
        <div>{offering === "encrypting" ? "Encrypting your hiding places in this browser…" : "Sealing the dare on Sepolia…"} <span className="muted">{Math.max(0, Math.round((now - offerStart) / 1000))}s elapsed</span>
          <div className="tiny muted">This usually takes 1–2 minutes: encrypting in your browser, then the network. Nothing is stuck.</div></div>
      </div>
    )}
  </>;

  async function onVoidDuel() {
    if (!burner || id === null || !duel) return;
    try {
      const hash = await G.voidDuel(burner, duel.challengeId);
      addTx(id, { label: "Void the duel", hash, note: "Not finished within 6 hours of the accept. If exactly one sack was opened and the other side had played at least one round, the side that opened takes the prize by forfeit; otherwise the dare is just called off. Both sacks can be revealed." });
    } catch (e) { console.warn("void", e); }
    await refreshDuel(burner, id);
  }

  // ---------------------------------------------------------------- render helpers
  const round = info?.round ?? 0;
  const secs = Math.max(0, Math.round((now - waitStart) / 1000));
  const kOdds = 2 + Math.min(round, 3);
  // Your next gift, from what only you know: your own decrypted events. One of your 4 gifts is a sure Krampus and
  // one the jackpot (an elf's bell can still drop an extra Krampus on any gift, which this doesn't count).
  const nextOdds = (() => {
    if (!view || !info) return null;
    const left = 4 - info.round;
    if (left <= 0) return null;
    const seen = view.events.slice(0, info.round);
    const metK = seen.some((e) => e === 4 || e === 5), foundJ = seen.includes(3);
    const pick = (hiddenK: boolean) => {
      const normal = left - (hiddenK ? 1 : 0) - (foundJ ? 0 : 1);
      return (hiddenK ? 1 / left : 0) + (Math.max(normal, 0) / left) * (kOdds / 16);
    };
    // With one gift left and no jackpot yet, that gift is the jackpot, so the Krampus you met was the hidden one.
    const hi = metK && !foundJ && left === 1 ? pick(false) : pick(true), lo = metK ? pick(false) : hi;
    const pct = (x: number) => `${Math.round(100 * x)}%`;
    return { k: lo === hi ? pct(hi) : `${pct(lo)}–${pct(hi)}`, j: foundJ ? "0% (found)" : pct(1 / left), left };
  })();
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
              You play against three elves. Four rounds, sixteen wrapped gifts. One of your four gifts is a sure Krampus and
              another the jackpot, and nobody can see which. Everything in the sack, every elf decision and every haul is encrypted on-chain.
            </p>
            {invite?.ok && (
              <div className="card duel-invite" ref={inviteRef}>
                <h3>You have been dared</h3>
                <p className="muted small">
                  <span className="mono">{short(invite.guest)}</span> sealed a dare on sack #{invite.id.toString()} and is waiting for a rival: they hid Krampus and the
                  jackpot in your copy of it. You both play at the same time, with the same three elves, the same elf gifts and the same other draws,
                  each against the hiding places the other chose. Neither of you sees the other's haul; when both sacks are open the contract compares
                  them under FHE and reveals only who won (+{DUEL_PRIZE} cUSDT, at most {DUEL_PRIZES_PER_DAY} dare prizes a day). Your sack is paid only through the dare.
                </p>
                <p className="small dare-lead"><b>Hide Krampus and the jackpot in their sack.</b> They can't see where; neither can you see where they hid yours.</p>
                <HidePicker value={rivalPick} onChange={setRivalPick} disabled={!burner} />
                <div className="row wrapflex">
                  <button className="btn big red" onClick={() => onStart(invite.id, rivalPick)} disabled={!burner}>Seal and accept the dare</button>
                  <button className="btn ghost" onClick={() => { setInvite(null); window.history.replaceState(null, "", "/"); }}>Not this one</button>
                </div>
              </div>
            )}
            {invite && !invite.ok && invite.reason && <p className="small muted">Duel link: {invite.reason}.</p>}
            {!invite?.ok && <OpenDares me={burner?.account.address} onAccept={(cid) => pickDare(cid)} disabled={!burner} />}
            {pastDuel && (
              <p className="small">Your last sack is in a duel ({pastDuel.state === 3 ? "settled" : pastDuel.state === 4 ? "voided" : pastDuel.state === 2 ? "judged, waiting to be settled" : "still being played"}). <Link href={`/duel/${pastDuel.challengeId}`}>Open the duel</Link></p>
            )}
            {lastSack && (
              <div className="card last-sack">
                <p className="small" style={{ margin: "0 0 10px" }}>Your last sack, <Link href={`/verify/${lastSack.id}`}>#{lastSack.id.toString()}</Link>, is crowned and not revealed yet. {lastSack.duelOpen ? "Revealing it unlocks once its dare is settled." : "Revealing is optional: it publishes every draw, move and bell plan so anyone can replay it."}</p>
                <button className="btn ghost" onClick={() => onReveal(lastSack.id)} disabled={lastSack.duelOpen || revealing || !burner}>{revealing ? `Publishing the history… ${secs}s` : "Reveal and verify this sack"}</button>
              </div>
            )}
            <div className="row wrapflex">
              <button className={`btn big ${invite?.ok ? "ghost" : ""}`} onClick={() => onStart()} disabled={!burner}>Fill a new sack</button>
              <span className="muted small">{bundleReady ? "Your 20 moves are sealed and ready." : "Sealing your 20 possible moves in the background (once per game)…"}</span>
            </div>
          </div>
        )}

        {(phase === "filling" || phase === "sending" || phase === "peeking" || phase === "opening" || (phase === "crowning" && waitStart > 0 && step > 0)) && (
          <div className="wait" style={{ marginBottom: 16 }} ref={(el) => { if (el && !waitShown.current) { waitShown.current = true; el.scrollIntoView({ behavior: "smooth", block: "center" }); } }}>
            <div className="spinner" />
            <div>
              <div className="small muted" style={{ marginBottom: 4, fontStyle: "italic" }}>{BANTER[Math.floor(secs / 5) % BANTER.length]}</div>
              <div><b>{phase === "filling" ? (fillDuel ? "Accepting the dare" : "Filling the sack") : phase === "sending" || phase === "peeking" ? `Round ${round + (phase === "sending" ? 1 : 0)}: hands in the sack` : "Opening the sack"}</b> <span className="muted small">{secs}s elapsed</span></div>
              <div className="small muted" style={{ marginTop: 2 }}>{phase === "filling"
                ? (fillDuel ? "This usually takes 1–2 minutes (up to 3 when Sepolia is busy): encrypting in your browser, then the network. Nothing is stuck." : "This usually takes under 2 minutes: encrypting in your browser, then the network. Nothing is stuck.")
                : phase === "sending" || phase === "peeking" ? "This usually takes 10–40 seconds: one Sepolia transaction, then decrypting your gift for your key only."
                : "This usually takes 1–2 minutes: a Sepolia transaction, then the KMS proof of the winning seat."}</div>
              <ul className="steps">
                {phase === "filling" && !fillDuel && <>
                  <li className={step > 0 ? "done" : "now"}>Seal your 20 possible moves (encrypted in this browser, one proof)</li>
                  <li className={step > 0 ? "now" : ""}>Draw 16 gifts on-chain with FHE.randEuint8(16) on Sepolia</li>
                </>}
                {phase === "filling" && fillDuel && <>
                  <li className={step > 0 ? "done" : "now"}>Seal your 20 possible moves (encrypted in this browser, one proof)</li>
                  <li className={step > 1 ? "done" : step > 0 ? "now" : ""}>Encrypt where Krampus and the jackpot hide in their sack</li>
                  <li className={step > 1 ? "now" : ""}>Accept on-chain: copy their sealed sack and rewrite their four gifts with your hiding places</li>
                </>}
                {(phase === "sending" || phase === "peeking") && <>
                  <li className={step > 0 ? "done" : "now"}>Send your sealed move; you and 3 elves reach in (one transaction)</li>
                  <li className={step > 0 ? "now" : ""}>Peek at your gift: user-decrypt, only your key can read it</li>
                </>}
                {(phase === "opening" || phase === "crowning") && <>
                  <li className={step > 0 ? "done" : "now"}>Encrypted argmax over the hauls, then {duel && duel.rivalId > 0n ? "the duel is judged under FHE once both sacks are open" : "a confidential cUSDT payout (×3 if you won)"}</li>
                  <li className={step > 1 ? "done" : step > 0 ? "now" : ""}>Public-decrypt the winning seat, verify the KMS proof on-chain</li>
                </>}
              </ul>
            </div>
          </div>
        )}

        {info && id !== null && phase !== "lobby" && phase !== "boot" && (
          <>
            <div className="row between wrapflex" style={{ marginBottom: 12 }}>
              <h3>Sack #{id.toString()} {duel && duel.rivalId > 0n && <span className="badge">duel vs #{(duel.mine === "challenger" ? duel.rivalId : duel.challengeId).toString()}</span>} <span className="muted small" style={{ fontFamily: "var(--font-body)", fontWeight: 400 }}>{info.status === 1 && info.round < 4 ? (waiting ? "waiting for a rival" : `round ${info.round + 1} of 4`) : info.status === 1 ? "empty: open it" : info.status === 3 ? "crowned" : "opened"}</span></h3>
              <div className="odds">
                <button className="odd soundbtn" onClick={() => { const m = !muted; Sfx.setMuted(m); setMutedState(m); if (!m) Sfx.gift(); }} title="Sound effects">{muted ? "sound off" : "sound on"}</button>
                <span className="odd" title="One of your four gifts is a sure Krampus and one is the jackpot. The other two, and every elf gift, follow the odds.">your 4 gifts: <b>1 Krampus + 1 jackpot</b> hidden</span>
                <span className="odd">other draws: Krampus <b>{kOdds}/16</b></span>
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
                <div key={s} className={`seat ${phase === "choose" && !waiting && choice.reach && view?.bell && choice.plan === s && round + 0 < 4 ? "target" : ""}`}>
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
            {waiting && (
              <div className="card duel-invite dare-wait" style={{ marginBottom: 14 }}>
                <h3>Your dare is sealed</h3>
                <p className="small">Send this link; your rival hides Krampus and the jackpot in YOUR sack when they accept, then you both play.</p>
                {sealedDare && <p className="tiny muted">You hid Krampus in their gift <b>{sealedDare.trap + 1}</b> and the jackpot in gift <b>{sealedDare.treat + 1}</b>. Only you can read this.</p>}
                <div className="row wrapflex"><span className="linkbox mono" title="Your dare link">{challengeLink}</span><button className="btn" onClick={copyChallenge} disabled={!!offering}>{copied ? "Copied" : "Copy link"}</button></div>
                <div className="wait small"><div className="spinner" /><div>Waiting for a rival. This page checks every few seconds; Reach in and Stay unlock the moment they accept.</div></div>
                <button className="btn ghost small-btn" onClick={onCancelDare} disabled={cancelling}>{cancelling ? "Cancelling the dare…" : "Cancel the dare and play alone"}</button>
              </div>
            )}
            {duel && duel.mine === "challenger" && duel.rivalId > 0n && info.round === 0 && (
              <div className="card duel-invite dare-accepted pop" style={{ marginBottom: 14 }}>
                <h3>Your rival accepted and sealed your sack</h3>
                <p className="small" style={{ margin: 0 }}>Krampus is somewhere in your four gifts, where they put him, and so is the jackpot. They are playing their copy now, against the hiding places you chose{sealedDare ? ` (Krampus in their gift ${sealedDare.trap + 1}, the jackpot in gift ${sealedDare.treat + 1})` : ""}. Your move.</p>
              </div>
            )}
            {duel && duel.mine === "challenger" && duel.state === 5 && info.round === 0 && (
              <p className="small muted dare-cancelled">Dare called off. Your sack is a solo game again, with the house's hiding places, and pays as usual.</p>
            )}
            <div className="controls">
              <button className={`choice ${choice.reach ? "on" : ""}`} onClick={() => setChoice({ ...choice, reach: true })} disabled={!view.active || waiting}>
                <div className="row"><Gift size={30} /><b>Reach in</b></div>
                {nextOdds && <div className="small" style={{ margin: "2px 0" }}>Next gift: Krampus <b>{nextOdds.k}</b> · jackpot <b>{nextOdds.j}</b></div>}
                <div className="small muted">Take the next gift. {view.events.some((e) => e === 4 || e === 5) ? "You have met a Krampus, maybe the hidden one." : "Your hidden Krampus is still in one of your gifts."} {view.events.includes(3) ? "You found the jackpot." : "The jackpot is still in one of them too (unless an elf's bell dropped Krampus on it)."}</div>
              </button>
              <button className={`choice ${!choice.reach ? "on" : ""}`} onClick={() => setChoice({ ...choice, reach: false })} disabled={waiting}>
                <div className="row"><Fire size={30} /><b>Stay by the fire</b></div>
                <div className="small muted">Bank your haul, +1 a round. Permanent. Nobody can tell you stayed.</div>
              </button>
            </div>
            <div className="card" style={{ marginTop: 12, background: "rgba(0,0,0,.18)" }}>
              <div className="row between wrapflex">
                <div className="row"><Bell size={22} rung={!view.bell} /><b>{view.bell ? "Bell plan" : "Your bell is spent"}</b></div>
                <span className="tiny muted">sealed with your move, used only if you pull Krampus</span>
              </div>
              {view.bell ? <>
                <div className="small muted" style={{ margin: "6px 0 10px" }}>If Krampus grabs you, ring the bell and slip him into this elf's path. Aim at the leader, unless you think the leader is already by the fire (then he's wasted).</div>
                <div className="pills">
                  {[1, 2, 3].map((s) => (
                    <button key={s} className={`pill ${choice.plan === s ? "on" : ""}`} onClick={() => { setPlanTouched(true); setChoice({ ...choice, plan: s as 1 | 2 | 3 }); }}>
                      {NAMES[s]}{leader === s ? " (leading)" : ""}
                    </button>
                  ))}
                </div>
              </> : <div className="small muted" style={{ marginTop: 6 }}>You rang it already. If you pull Krampus again, he takes your whole haul.</div>}
            </div>
            {narrow && canChallenge && !duel?.offered && info.round === 0 && (
              <div className="phone-only dare-inline" style={{ marginTop: 14 }}>
                <p className="small" style={{ margin: "0 0 6px" }}><b>Dare a friend first.</b> Hide Krampus and the jackpot in their sack; only before round 1. Your sack then waits until they accept and hide yours.</p>
                {darePicker(true)}
                <button className="btn small-btn" onClick={copyChallenge} disabled={!!offering}>{offerLabel}</button>
              </div>
            )}
            <div className="row wrapflex" style={{ marginTop: 14 }}>
              <button className="btn big red" onClick={onPlay} disabled={!!offering || waiting || cancelling}>{waiting ? "Waiting for your rival…" : choice.reach && view.active ? `Reach in (round ${info.round + 1})` : `Stay by the fire (round ${info.round + 1})`}</button>
              <span className="tiny muted">One Sepolia transaction. Your move is already encrypted.</span>
            </div>
          </div>
        )}

        {phase === "choose" && info && info.round >= 4 && (
          <div className="reveal" style={{ marginTop: 16 }}>
            <h2>The sack is empty</h2>
            <p className="muted">{duel && duel.rivalId > 0n
              ? <>Open it: the contract finds the biggest haul under encryption and reveals only the winning seat. A duelled sack is paid only through the dare: if your haul ({view?.haul ?? "?"}) beats your rival's, you get +{DUEL_PRIZE} cUSDT (at most {DUEL_PRIZES_PER_DAY} dare prizes a day).</>
              : <>Open it: the contract finds the biggest haul under encryption and reveals only the winning seat. Your haul ({view?.haul ?? "?"}) is paid privately in cUSDT: ×3 if you won, as is if you didn't.</>}</p>
            <button className="btn big" onClick={onOpen}>Open the sack</button>
          </div>
        )}

        {phase === "reveal" && lastEvent !== null && (() => {
          const t = eventText(lastEvent, lastPlan);
          return (
            <div className="reveal" style={{ marginTop: 16 }} ref={(el) => { if (el && revealShown.current !== info?.round) { revealShown.current = info?.round ?? -1; el.scrollIntoView({ behavior: "smooth", block: "center" }); } }}>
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
            {duel && duel.rivalId > 0n && (
              <div className="card duel-result" style={{ margin: "0 auto 18px", maxWidth: 560 }}>
                {duel.state >= 3 ? (() => { const v = duelVerdict(duel, info, rivalInfo); return <><h2>{v.title}</h2><p className="muted small">{v.sub}</p></>; })()
                  : duel.state === 2 ? <><h3>Comparing the two hauls…</h3><p className="muted small">Both sacks are open. The contract compared the hauls under FHE; fetching the KMS proof of the outcome and settling the duel on-chain.</p></>
                  : <><h3>Waiting for your rival</h3><p className="muted small">Sack #{(duel.mine === "challenger" ? duel.rivalId : duel.challengeId).toString()} is {rivalInfo ? (rivalInfo.status === 1 ? `on round ${Math.min(rivalInfo.round + 1, 4)} of 4` : "opening") : "still playing"}. The duel settles itself when both sacks are open; this page checks every few seconds.</p>
                      {canVoid && <button className="btn small-btn ghost" onClick={onVoidDuel}>Not finished 6 hours after the accept: void the dare</button>}</>}
                <Link href={`/duel/${duel.challengeId}`} className="small">Duel page</Link>
              </div>
            )}
            <div className="pop" style={{ display: "inline-block" }}>{info.winnerSeat === 0 ? <Crown size={duel && duel.rivalId > 0n ? 48 : 80} /> : <Elf size={duel && duel.rivalId > 0n ? 48 : 80} hat={info.winnerSeat - 1} />}</div>
            {duel && duel.rivalId > 0n ? <h4 className="at-table">At your own table: {info.winnerSeat === 0 ? "you beat the three elves" : `${NAMES[info.winnerSeat]} won the night`}</h4> : <h2>{info.winnerSeat === 0 ? "You take the crown" : `${NAMES[info.winnerSeat]} wins the night`}</h2>}
            <p className="muted">Only the winning seat was revealed. Nobody, not even the elves, knows the other hauls.</p>
            {stocking !== null && (
              <p><b>Your stocking: {stocking} cUSDT</b> <span className="muted small">(confidential ERC-7984 balance, decrypted only for you)</span></p>
            )}
            {recap && view && (
              <div className="card recap" style={{ margin: "14px auto", maxWidth: 520, textAlign: "left" }}>
                <h4><Lock size={11} /> Your recap, decrypted for you only</h4>
                <ul className="small">
                  {duel && duel.rivalId > 0n && <li>Your rival hid Krampus in gift <b>{recap.trap + 1}</b> and the jackpot in gift <b>{recap.treat + 1}</b>.</li>}
                  {duel && duel.rivalId > 0n && sealedDare && <li>You hid Krampus in their gift <b>{sealedDare.trap + 1}</b> and the jackpot in their gift <b>{sealedDare.treat + 1}</b>.</li>}
                  <li>{duel && duel.rivalId > 0n ? <>Gift {recap.trap + 1}, their Krampus</> : <>Krampus was hiding in gift <b>{recap.trap + 1}</b></>}: {({ 4: "your bell caught him and slipped him to an elf.", 5: "he took your haul.", 6: "you were by the fire, so he never got you." } as Record<number, string>)[view.events[recap.trap] ?? -1] ?? "he was there."}</li>
                  <li>{duel && duel.rivalId > 0n ? <>Gift {recap.treat + 1}, their jackpot</> : <>The jackpot was in gift <b>{recap.treat + 1}</b></>}: {view.events[recap.treat] === 3 ? "you found it (+15)." : view.events[recap.treat] === 6 ? "you left it in the sack." : "an elf's bell put Krampus over it."}</li>
                  <li>You finished <b>{["", "1st", "2nd", "3rd", "4th"][recap.rank]}</b> of 4 at the table.</li>
                  {[0, 1, 2, 3].filter((r) => recap.ambush & (1 << r)).map((r) => <li key={r}>{ambushLine(r, view.events[r])}</li>)}
                  {recap.ambush === 0 && <li>No elf's bell put Krampus into any of your gifts.</li>}
                </ul>
                <p className="tiny muted" style={{ margin: 0 }}>These come from ciphertexts the contract shared with your key at openSack. The chain still shows only the winning seat.</p>
              </div>
            )}
            <div className="row wrapflex" style={{ justifyContent: "center", marginTop: 10 }}>
              <button className="btn" onClick={() => onStart()}>Fill a new sack</button>
              <button className="btn ghost" onClick={() => onReveal()} disabled={duelOpen || revealing} title={duelOpen ? "Locked until the duel is settled" : undefined}>{revealing ? `Publishing the history… ${secs}s` : "Reveal and verify this sack"}</button>
            </div>
            <p className="tiny muted" style={{ marginTop: 10 }}>{duelOpen ? "Revealing is locked until the dare is settled: you both played these elves and elf gifts, so they stay sealed until then." : "Revealing is optional. It publishes every draw, move and bell plan of this game so anyone can replay it."}</p>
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
        {id !== null && phase !== "done" && (canChallenge || waiting || (duel && duel.rivalId > 0n)) && (
          <div className="card split">
            <h4>Duel</h4>
            {canChallenge || waiting ? (
              <>
                <p className="tiny muted" style={{ margin: "0 0 8px" }}>{waiting ? "Your dare is sealed. When a rival accepts, they hide Krampus and the jackpot in your sack; then you both play at the same time." : `Dare a friend: you hide Krampus and the jackpot in their sack, they hide them in yours. Seal it before round 1; your sack waits until they accept. A duelled sack is paid only through the dare prize (+${DUEL_PRIZE} cUSDT to the winner, at most ${DUEL_PRIZES_PER_DAY} a day).`}</p>
                {waiting ? darePicker(true) : narrow ? <p className="tiny muted" style={{ margin: 0 }}>Pick the hiding places and seal the dare under your moves.</p> : <>
                  {darePicker(true)}
                  <div className="row wrapflex"><span className="linkbox mono" title="Your dare link">{challengeLink}</span><button className="btn small-btn" onClick={copyChallenge} disabled={!!offering}>{offering ? "Sealing…" : copied ? "Copied" : "Seal the dare and copy link"}</button></div>
                </>}
              </>
            ) : duel && (
              <p className="tiny muted" style={{ margin: 0 }}>Same elves and elf gifts as #{(duel.mine === "challenger" ? duel.rivalId : duel.challengeId).toString()}; each of you plays against the hiding places the other chose.{sealedDare ? ` You hid Krampus in their gift ${sealedDare.trap + 1} and the jackpot in gift ${sealedDare.treat + 1}.` : ""} {rivalInfo ? (rivalInfo.status === 1 ? `Your rival is on round ${Math.min(rivalInfo.round + 1, 4)} of 4.` : "Your rival has opened their sack.") : ""} Their haul is a ciphertext you can't read, and yours is to them. <Link href={`/duel/${duel.challengeId}`}>Duel page</Link></p>
            )}
          </div>
        )}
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
