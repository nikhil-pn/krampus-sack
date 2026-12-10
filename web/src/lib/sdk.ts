"use client";
import { createConfig, ZamaSDK, indexedDBStorage, IndexedDBStorage } from "@zama-fhe/sdk";
import { sepolia as fheSepolia } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { ViemProvider, ViemSigner } from "@zama-fhe/sdk/viem";
import { RPC_URL } from "./chain";
import type { Burner } from "./burner";

// Zama SDK bound to the burner: the decrypt permit (EIP-712) is signed silently by the burner key.
export function makeSdk(b: Burner) {
  const chain = { ...fheSepolia, relayerUrl: `${window.location.origin}/api/relayer`, network: RPC_URL } as const;
  const config = createConfig({
    chains: [chain],
    provider: new ViemProvider({ publicClient: b.publicClient }),
    signer: new ViemSigner({ walletClient: b.walletClient }),
    storage: indexedDBStorage,
    permitStorage: new IndexedDBStorage("KrampusPermits"),
    relayers: { [chain.id]: web() },
  });
  return new ZamaSDK(config);
}
