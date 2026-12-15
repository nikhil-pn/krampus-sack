"use client";
import { decodeEventLog, formatEther, type Hex } from "viem";
import type { ZamaSDK } from "@zama-fhe/sdk";
import { CUSDT_ADDRESS, SACK_ADDRESS, cusdtAbi, sackAbi } from "./chain";
import type { Burner } from "./burner";

export type GameInfo = { guest: string; status: number; round: number; winnerSeat: number; sackRevealed: boolean; startedAt: number };
export type GuestView = { haul: number; bell: boolean; active: boolean; whisper: number; events: (number | null)[] };

// ------------------------------------------------------------------ gas from the drip

export async function ensureFunds(b: Burner): Promise<string> {
  const bal = await b.publicClient.getBalance({ address: b.account.address });
  if (bal >= 1_000_000_000_000_000n / 1000n) return formatEther(bal); // ≥ 0.001 ETH is plenty (a game ≈ 0.0001)
  // Retry with backoff: the faucet can be busy (shared IP) or a serverless instance can be cold.
  for (let attempt = 0; ; attempt++) {
    const r = await fetch("/api/drip", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: b.account.address }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) {
      if (j.hash) await b.publicClient.waitForTransactionReceipt({ hash: j.hash as Hex });
      break;
    }
    // Someone else's drip may have landed meanwhile (another tab), so re-check the balance.
    const now = await b.publicClient.getBalance({ address: b.account.address });
    if (now >= 1_000_000_000_000_000n / 1000n) break;
    if (attempt >= 5) throw new Error(j.error || `drip failed (${r?.status ?? "network"})`);
    const wait = Math.min(Number(j.retryAfter) || 5 * (attempt + 1), 30);
    await new Promise((res) => setTimeout(res, wait * 1000));
  }
  return formatEther(await b.publicClient.getBalance({ address: b.account.address }));
}

// ------------------------------------------------------------------ encrypted move bundle
//
// Encrypting takes 8–25 s, so all 20 possible moves of a game are encrypted ONCE, in one proof,
// before the game starts: per round {reach, stay} and bell plans {1,2,3}. The order is shuffled
// in this browser, so the position of the handle you submit says nothing about its value, and
// every handle is used at most once. Each round then only costs one transaction.

type Slot = { r: number; k: "reach" | "plan"; v: number };
type Bundle = { user: string; game: string | null; createdAt: number; order: Slot[]; handles: Hex[]; proof: Hex };
const bundleKey = (user: string) => `krampus-sack:bundles:${SACK_ADDRESS}:${user}`;

function loadBundles(user: string): Bundle[] {
  try { return JSON.parse(localStorage.getItem(bundleKey(user)) || "[]"); } catch { return []; }
}
function saveBundles(user: string, list: Bundle[]) {
  localStorage.setItem(bundleKey(user), JSON.stringify(list.slice(-8)));
}

let pending: Promise<Bundle> | null = null;

export function freeBundleReady(user: string) {
  return loadBundles(user).some((x) => x.game === null);
}

export async function prepareBundle(sdk: ZamaSDK, user: `0x${string}`): Promise<Bundle> {
  const free = loadBundles(user).find((x) => x.game === null);
  if (free) return free;
  if (pending) return pending;
  pending = (async () => {
    const order: Slot[] = [];
    for (let r = 0; r < 4; r++) order.push({ r, k: "reach", v: 1 }, { r, k: "reach", v: 0 }, { r, k: "plan", v: 1 }, { r, k: "plan", v: 2 }, { r, k: "plan", v: 3 });
    const rnd = new Uint32Array(order.length);
    crypto.getRandomValues(rnd);
    for (let i = order.length - 1; i > 0; i--) { const j = rnd[i] % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    const enc = await sdk.encrypt({
      values: order.map((x) => (x.k === "reach" ? { type: "ebool" as const, value: x.v === 1 } : { type: "euint8" as const, value: BigInt(x.v) })),
      contractAddress: SACK_ADDRESS,
      userAddress: user,
    });
    const b: Bundle = { user, game: null, createdAt: Date.now(), order, handles: [...enc.encryptedValues] as Hex[], proof: enc.inputProof };
    saveBundles(user, [...loadBundles(user), b]);
    return b;
  })().finally(() => { pending = null; });
  return pending;
}

function bundleFor(user: string, id: bigint): Bundle | undefined {
  return loadBundles(user).find((x) => x.game === id.toString());
}
export function hasBundleFor(user: string, id: bigint) {
  return !!bundleFor(user, id);
}
function assign(user: string, bundle: Bundle, id: bigint) {
  saveBundles(user, loadBundles(user).map((x) => (x.createdAt === bundle.createdAt && x.proof === bundle.proof ? { ...x, game: id.toString() } : x)));
}

// ------------------------------------------------------------------ transactions

async function send(b: Burner, functionName: string, args: readonly unknown[], extraGas = 0n) {
  const req = { address: SACK_ADDRESS, abi: sackAbi, functionName, args, account: b.account } as any;
  const est = await b.publicClient.estimateContractGas(req);
  const want = (est * 125n) / 100n + extraGas;
  const gas = want > 16_000_000n ? 16_000_000n : want;
  const hash = await b.walletClient.writeContract({ ...req, gas });
  const receipt = await b.publicClient.waitForTransactionReceipt({ hash, timeout: 180_000 });
  if (receipt.status !== "success") throw new Error(`${functionName} reverted (${hash})`);
  return receipt;
}

export type Layout = { trap: number; treat: number };

/** Encrypt hiding places (rounds 0..3, trap != treat) for this contract and this player: one input proof. */
async function encryptLayout(sdk: ZamaSDK, b: Burner, l: Layout) {
  if (!(l.trap >= 0 && l.trap < 4 && l.treat >= 0 && l.treat < 4 && l.trap !== l.treat)) throw new Error("Pick two different gifts for Krampus and the jackpot.");
  const enc = await sdk.encrypt({
    values: [{ type: "euint8" as const, value: BigInt(l.trap) }, { type: "euint8" as const, value: BigInt(l.treat) }],
    contractAddress: SACK_ADDRESS,
    userAddress: b.account.address,
  });
  const [t, j] = enc.encryptedValues as Hex[];
  return { t, j, proof: enc.inputProof as Hex };
}

/** Fill a new sack, or (duelOf > 0) accept a sealed dare and play that sack: `layout` is where the rival hides
 *  Krampus and the jackpot in the challenger's sack, sealed in the same transaction as the accept.
 *  onStep: 1 = moves sealed, 2 = hiding places encrypted (duel only). */
export async function startGame(sdk: ZamaSDK, b: Burner, duelOf: bigint = 0n, layout?: Layout, onStep?: (n: number) => void) {
  const bundle = await prepareBundle(sdk, b.account.address);
  onStep?.(1);
  let receipt;
  if (duelOf > 0n) {
    if (!layout) throw new Error("Pick where Krampus and the jackpot hide in their sack first.");
    const enc = await encryptLayout(sdk, b, layout);
    onStep?.(2);
    receipt = await send(b, "acceptDuel", [duelOf, enc.t, enc.j, enc.proof]);
  } else receipt = await send(b, "newGame", []);
  let id: bigint | null = null;
  for (const log of receipt.logs) {
    try {
      const ev = decodeEventLog({ abi: sackAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "GameStarted") id = (ev.args as any).id;
    } catch {}
  }
  if (id === null) id = await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "lastGameOf", args: [b.account.address] });
  assign(b.account.address, bundle, id);
  return { id, hash: receipt.transactionHash };
}

export async function playRound(b: Burner, id: bigint, round: number, reach: boolean, plan: 1 | 2 | 3) {
  const bundle = bundleFor(b.account.address, id);
  if (!bundle) throw new Error("This game's sealed moves live in another browser. Start a new sack here.");
  const at = (k: Slot["k"], v: number) => bundle.handles[bundle.order.findIndex((x) => x.r === round && x.k === k && x.v === v)];
  const receipt = await send(b, "playRound", [id, at("reach", reach ? 1 : 0), at("plan", plan), bundle.proof]);
  return receipt.transactionHash;
}

/** In a dare both players open at about the same time: whoever lands second also judges the dare under FHE
 *  (about +0.5M gas), which an estimate made before the other side's open landed doesn't include. */
const JUDGE_HEADROOM = 800_000n;

export async function openSack(b: Burner, id: bigint) {
  return (await send(b, "openSack", [id], JUDGE_HEADROOM)).transactionHash;
}

/** Public decryption right after the transaction that allowed it can fail on a lagging RPC node (the relayer
 *  checks the ACL per handle). Retry a few times before giving up. */
export async function decryptPublic(sdk: ZamaSDK, handles: Hex[]) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await sdk.decryption.decryptPublicValues(handles);
    } catch (e) {
      if (attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}

export async function crownWinner(sdk: ZamaSDK, b: Burner, id: bigint) {
  const h = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "winnerHandle", args: [id] })) as Hex;
  const res = await decryptPublic(sdk, [h]);
  const seat = Number(res.clearValues[h]);
  const receipt = await send(b, "crown", [id, seat, res.decryptionProof]);
  return { seat, hash: receipt.transactionHash };
}

// ------------------------------------------------------------------ duels

export type DuelView = {
  challengeId: bigint; // the challenger's game id = the duel id
  rivalId: bigint; // 0 while nobody has accepted
  state: number; // 0 open, 1 live, 2 judged, 3 settled, 4 void, 5 cancelled
  outcome: number; // once settled: 0 challenger won, 1 tie → coin to challenger, 2 rival won, 3 tie → coin to rival
  result: Hex;
  mine: "challenger" | "rival";
  offered: boolean; // the challenger offered the sack (a rival can only accept an offered sack)
};

/** The duel a game belongs to, from either side. */
export async function readDuel(b: Pick<Burner, "publicClient">, id: bigint): Promise<DuelView> {
  const cid = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "challengeOf", args: [id] })) as bigint;
  const challengeId = cid > 0n ? cid : id;
  const [r, offered] = await Promise.all([
    b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelInfo", args: [challengeId] }) as Promise<unknown> as Promise<any[]>,
    b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelOffered", args: [challengeId] }) as Promise<unknown> as Promise<boolean>,
  ]);
  return { challengeId, rivalId: r[0] as bigint, state: Number(r[1]), outcome: Number(r[2]), result: r[3] as Hex, mine: cid > 0n ? "rival" : "challenger", offered };
}

/** A sealed dare nobody has accepted or cancelled yet: the challenger's sack waits (playRound reverts). */
export const isWaiting = (d: DuelView | null | undefined) => !!d && d.offered && d.state === 0 && d.rivalId === 0n;

/** Seal a dare on your sack (guest only): encrypt where Krampus (`trap`) and the jackpot (`treat`) hide in the
 *  rival's four gifts, rounds 0..3, then offer the duel. Nobody can accept a sack that wasn't offered.
 *  Your sack then waits until a rival accepts (and seals your hiding places) or you cancel the dare. */
export async function offerDuel(sdk: ZamaSDK, b: Burner, id: bigint, trap: number, treat: number) {
  const enc = await encryptLayout(sdk, b, { trap, treat });
  return (await send(b, "offerDuel", [id, enc.t, enc.j, enc.proof])).transactionHash;
}

/** Withdraw a dare nobody accepted (challenger only): the sack then plays as a normal solo game. */
export async function cancelDuel(b: Burner, id: bigint) {
  return (await send(b, "cancelDuel", [id])).transactionHash;
}

export type Recap = { trap: number; treat: number; rank: number; ambush: number };

/** Private recap after openSack (guest only): where Krampus and the jackpot hid, your place, ambushed rounds. */
export async function decryptRecap(sdk: ZamaSDK, b: Burner, id: bigint): Promise<Recap> {
  const r = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "recapHandles", args: [id] })) as unknown as Hex[];
  const out = await sdk.decryption.decryptValues(r.map((h) => ({ encryptedValue: h, contractAddress: SACK_ADDRESS })));
  return { trap: Number(out[r[0]]), treat: Number(out[r[1]]), rank: Number(out[r[2]]), ambush: Number(out[r[3]]) };
}

/** The hiding places you sealed for the other player, from either side: the challenger's are the duel's
 *  dareHandles; the rival's are the challenger game's trap/treat (written at accept, readable by the rival). */
export async function decryptMySeal(sdk: ZamaSDK, b: Burner, d: Pick<DuelView, "challengeId" | "mine">): Promise<Layout> {
  const r = (d.mine === "challenger"
    ? await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "dareHandles", args: [d.challengeId] })
    : await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "recapHandles", args: [d.challengeId] })) as unknown as Hex[];
  const out = await sdk.decryption.decryptValues([r[0], r[1]].map((h) => ({ encryptedValue: h, contractAddress: SACK_ADDRESS })));
  return { trap: Number(out[r[0]]), treat: Number(out[r[1]]) };
}

/** The hiding places you sealed for your rival (challenger only). */
export async function decryptDare(sdk: ZamaSDK, b: Burner, challengeId: bigint): Promise<Layout> {
  return decryptMySeal(sdk, b, { challengeId, mine: "challenger" });
}

/** Void a duel that is still not judged DUEL_WINDOW (6 h) after the rival accepted (anyone may do this). */
export async function voidDuel(b: Burner, challengeId: bigint) {
  return (await send(b, "voidDuel", [challengeId])).transactionHash;
}

/** Fetch the KMS proof of a judged duel and settle it on-chain (anyone may do this). */
export async function settleDuel(sdk: ZamaSDK, b: Burner, challengeId: bigint) {
  const d = await readDuel(b, challengeId);
  const res = await decryptPublic(sdk, [d.result]);
  const outcome = Number(res.clearValues[d.result]);
  const receipt = await send(b, "settleDuel", [challengeId, outcome, res.decryptionProof]);
  return { outcome, hash: receipt.transactionHash };
}

export async function readDuelWins(b: Pick<Burner, "publicClient" | "account">) {
  return Number(await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "duelWins", args: [b.account.address] }));
}

export async function revealSack(b: Burner, id: bigint) {
  return (await send(b, "revealSack", [id])).transactionHash;
}

// ------------------------------------------------------------------ reads

export async function readGame(b: Pick<Burner, "publicClient">, id: bigint): Promise<GameInfo> {
  const r = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "gameInfo", args: [id] })) as unknown as any[];
  return { guest: r[0], status: Number(r[1]), round: Number(r[2]), winnerSeat: Number(r[3]), sackRevealed: r[4], startedAt: Number(r[5]) };
}

export async function lastGame(b: Burner): Promise<bigint> {
  return (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "lastGameOf", args: [b.account.address] })) as bigint;
}

export async function readStats(b: Burner) {
  const [crowns, played] = await Promise.all([
    b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "crowns", args: [b.account.address] }),
    b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "gamesPlayed", args: [b.account.address] }),
  ]);
  return { crowns: Number(crowns), played: Number(played) };
}

/** Private view: decrypt what only the guest may see (one silent EIP-712 permit, cached). */
export async function decryptGuest(sdk: ZamaSDK, b: Burner, id: bigint, roundsPlayed: number): Promise<GuestView> {
  const r = (await b.publicClient.readContract({ address: SACK_ADDRESS, abi: sackAbi, functionName: "guestHandles", args: [id] })) as unknown as any[];
  const [haul, bell, active, whisper, mine] = r as [Hex, Hex, Hex, Hex, Hex[]];
  const wanted = [haul, bell, active, ...(roundsPlayed > 0 ? [whisper] : []), ...mine.slice(0, roundsPlayed)];
  const out = await sdk.decryption.decryptValues(wanted.map((h) => ({ encryptedValue: h, contractAddress: SACK_ADDRESS })));
  return {
    haul: Number(out[haul]),
    bell: Boolean(out[bell]),
    active: Boolean(out[active]),
    whisper: roundsPlayed > 0 ? Number(out[whisper]) : 0,
    events: [0, 1, 2, 3].map((i) => (i < roundsPlayed ? Number(out[mine[i]]) : null)),
  };
}

export async function decryptStocking(sdk: ZamaSDK, b: Burner): Promise<number> {
  const h = (await b.publicClient.readContract({ address: CUSDT_ADDRESS, abi: cusdtAbi, functionName: "confidentialBalanceOf", args: [b.account.address] })) as Hex;
  if (/^0x0+$/.test(h)) return 0;
  const out = await sdk.decryption.decryptValues([{ encryptedValue: h, contractAddress: CUSDT_ADDRESS }]);
  return Number(out[h]) / 1e6;
}
