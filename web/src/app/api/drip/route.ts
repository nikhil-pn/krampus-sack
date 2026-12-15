import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, createWalletClient, http, isAddress, parseEther, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { RPC_URL, sepolia } from "@/lib/chain";

// Tiny Sepolia gas faucet for in-browser burner wallets. A full game is ~50M gas (~0.0001 SepETH at
// today's ~0.002 gwei), so each drip covers ~60M gas at the current price, within [0.0015, 0.02] SepETH.
const MIN_DRIP = parseEther("0.0015");
const MAX_DRIP = parseEther("0.02");
const ONLY_BELOW = parseEther("0.001");
// Shared budget across all serverless instances, read from the chain itself: the faucet's nonce now
// minus its nonce ~20 minutes ago (100 blocks, inside a full node's recent-state window).
const BUDGET_BLOCKS = 100n;
const BUDGET_DRIPS = 30;
// Judges often share one office/VPN IP, so the IP limit is a budget (6 drips / 10 min), and the
// per-address limit stops one burner from draining it. Funded wallets are never throttled.
const WINDOW_MS = 10 * 60_000;
const PER_IP = 6;
const hitsByIp = new Map<string, number[]>();
const lastByAddr = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    return await drip(req);
  } catch (e: any) {
    // RPC hiccup or a nonce race between concurrent drips: tell the client to retry shortly.
    console.error("drip", e?.shortMessage || e?.message);
    return NextResponse.json({ error: "faucet busy, retrying", retryAfter: 5 }, { status: 503, headers: { "retry-after": "5" } });
  }
}

async function drip(req: NextRequest) {
  const key = process.env.DRIP_PRIVATE_KEY as Hex | undefined;
  if (!key) return NextResponse.json({ error: "faucet not configured" }, { status: 503 });
  const { address } = await req.json().catch(() => ({}));
  if (typeof address !== "string" || !isAddress(address)) return NextResponse.json({ error: "bad address" }, { status: 400 });

  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const bal = await publicClient.getBalance({ address });
  if (bal >= ONLY_BELOW) return NextResponse.json({ ok: true, skipped: "already has gas" });

  const addr = address.toLowerCase();
  const hits = (hitsByIp.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  const addrWait = WINDOW_MS - (now - (lastByAddr.get(addr) || 0));
  if (addrWait > 0 || hits.length >= PER_IP) {
    const retryAfter = Math.ceil((addrWait > 0 ? Math.min(addrWait, 30_000) : WINDOW_MS - (now - hits[0])) / 1000);
    return NextResponse.json({ error: "faucet busy, retrying", retryAfter }, { status: 429, headers: { "retry-after": String(retryAfter) } });
  }
  const account = privateKeyToAccount(key);
  try {
    const head = await publicClient.getBlockNumber();
    const [nowN, thenN] = await Promise.all([
      publicClient.getTransactionCount({ address: account.address, blockNumber: head }),
      publicClient.getTransactionCount({ address: account.address, blockNumber: head - BUDGET_BLOCKS }),
    ]);
    if (nowN - thenN >= BUDGET_DRIPS) {
      return NextResponse.json({ error: "faucet budget used up for now, retrying", retryAfter: 30 }, { status: 429, headers: { "retry-after": "30" } });
    }
  } catch {
    // an RPC without recent state: skip the shared budget rather than block players
  }
  hits.push(now);
  hitsByIp.set(ip, hits);
  lastByAddr.set(addr, now);

  const gasPrice = await publicClient.getGasPrice();
  const want = (gasPrice * 60_000_000n * 3n) / 2n;
  const drip = want < MIN_DRIP ? MIN_DRIP : want > MAX_DRIP ? MAX_DRIP : want;
  const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC_URL) });
  const hash = await walletClient.sendTransaction({ to: address, value: drip });
  return NextResponse.json({ ok: true, hash });
}
