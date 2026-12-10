"use client";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { RPC_URL, sepolia } from "./chain";

// A throwaway Sepolia key kept in this browser only, so the game never needs a wallet popup.
const KEY = "krampus-sack:burner";

export function loadBurner() {
  let pk = localStorage.getItem(KEY) as Hex | null;
  if (!pk) {
    pk = generatePrivateKey();
    localStorage.setItem(KEY, pk);
  }
  const account = privateKeyToAccount(pk);
  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC_URL) });
  return { account, publicClient, walletClient };
}

export function exportBurnerKey(): string | null {
  return localStorage.getItem(KEY);
}

export type Burner = ReturnType<typeof loadBurner>;
