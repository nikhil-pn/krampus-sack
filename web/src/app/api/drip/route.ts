import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, createWalletClient, http, isAddress, parseEther, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { RPC_URL, sepolia } from "@/lib/chain";

// Tiny Sepolia gas faucet for in-browser burner wallets. A full game costs about 0.0001 SepETH.
const DRIP = parseEther("0.004");
const ONLY_BELOW = parseEther("0.001");
const COOLDOWN_MS = 60_000;
const lastByIp = new Map<string, number>();

export async function POST(req: NextRequest) {
  const key = process.env.DRIP_PRIVATE_KEY as Hex | undefined;
  if (!key) return NextResponse.json({ error: "faucet not configured" }, { status: 503 });
  const { address } = await req.json().catch(() => ({}));
  if (typeof address !== "string" || !isAddress(address)) return NextResponse.json({ error: "bad address" }, { status: 400 });

  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if (now - (lastByIp.get(ip) || 0) < COOLDOWN_MS) return NextResponse.json({ error: "slow down, try again in a minute" }, { status: 429 });

  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const bal = await publicClient.getBalance({ address });
  if (bal >= ONLY_BELOW) return NextResponse.json({ ok: true, skipped: "already has gas" });

  const account = privateKeyToAccount(key);
  const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC_URL) });
  lastByIp.set(ip, now);
  const hash = await walletClient.sendTransaction({ to: address, value: DRIP });
  return NextResponse.json({ ok: true, hash });
}
