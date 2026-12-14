import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, createWalletClient, http, isAddress, parseEther, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { RPC_URL, sepolia } from "@/lib/chain";

// Tiny Sepolia gas faucet for in-browser burner wallets. A full game costs about 0.0001 SepETH.
const DRIP = parseEther("0.004");
const ONLY_BELOW = parseEther("0.001");
// Judges often share one office/VPN IP, so the IP limit is a budget (6 drips / 10 min), and the
// per-address limit stops one burner from draining it. Funded wallets are never throttled.
const WINDOW_MS = 10 * 60_000;
const PER_IP = 6;
const hitsByIp = new Map<string, number[]>();
const lastByAddr = new Map<string, number>();

export async function POST(req: NextRequest) {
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
  hits.push(now);
  hitsByIp.set(ip, hits);
  lastByAddr.set(addr, now);

  const account = privateKeyToAccount(key);
  const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC_URL) });
  const hash = await walletClient.sendTransaction({ to: address, value: DRIP });
  return NextResponse.json({ ok: true, hash });
}
