// Measure SDK input-encryption latency against the Sepolia relayer (no tx sent).
import { createConfig, ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { sepolia as fheSepolia } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
import { ViemProvider, ViemSigner } from "@zama-fhe/sdk/viem";
import { createPublicClient, createWalletClient, http } from "viem";
import { sepolia } from "viem/chains";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const account = privateKeyToAccount(generatePrivateKey());
const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });
const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC) });
const chain = { ...fheSepolia, network: RPC };
const config = createConfig({ chains: [chain], provider: new ViemProvider({ publicClient }), signer: new ViemSigner({ walletClient }), storage: memoryStorage, relayers: { [chain.id]: node() } });
const sdk = new ZamaSDK(config);
const GAME = "0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6";
for (let i = 0; i < 3; i++) {
  const t = Date.now();
  const r = await sdk.encrypt({ values: [{ type: "ebool", value: true }, { type: "euint8", value: 2n }], contractAddress: GAME, userAddress: account.address });
  console.log(`encrypt #${i}: ${((Date.now() - t) / 1000).toFixed(1)}s, ${r.encryptedValues.length} handles, proof ${r.inputProof.length} chars`);
}
const t = Date.now();
await Promise.all([0, 1, 2, 3].map((v) => sdk.encrypt({ values: [{ type: "ebool", value: true }, { type: "euint8", value: BigInt(v) }], contractAddress: GAME, userAddress: account.address })));
console.log(`4 parallel: ${((Date.now() - t) / 1000).toFixed(1)}s`);
process.exit(0);
