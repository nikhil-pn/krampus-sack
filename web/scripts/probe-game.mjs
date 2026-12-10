// Sepolia probe of the browser flow: one shuffled 20-value proof reused for all 4 rounds,
// viem writes, SDK user-decrypt and public-decrypt. Uses DEPLOYER_PRIVATE_KEY.
import { createConfig, ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { sepolia as fheSepolia } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
import { ViemProvider, ViemSigner } from "@zama-fhe/sdk/viem";
import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { sepolia } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const GAME = "0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6";
const abi = parseAbi([
  "function newGame() returns (uint256)",
  "function lastGameOf(address) view returns (uint256)",
  "function playRound(uint256 id, bytes32 reachIn, bytes32 planIn, bytes proof)",
  "function guestHandles(uint256 id) view returns (bytes32 haul, bytes32 bell, bytes32 active, bytes32 whisper, bytes32[4] myEvents)",
]);
const account = privateKeyToAccount(process.env.DEPLOYER_PRIVATE_KEY);
const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });
const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC) });
const chain = { ...fheSepolia, network: RPC };
const sdk = new ZamaSDK(createConfig({ chains: [chain], provider: new ViemProvider({ publicClient }), signer: new ViemSigner({ walletClient }), storage: memoryStorage, relayers: { [chain.id]: node() } }));
const t0 = Date.now(); const lap = (m) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`);
const send = async (fn, args) => { const h = await walletClient.writeContract({ address: GAME, abi, functionName: fn, args }); const r = await publicClient.waitForTransactionReceipt({ hash: h }); if (r.status !== "success") throw new Error(`${fn} reverted ${h}`); return r; };

// 20 values: per round [reach T, reach F, plan 1, plan 2, plan 3], shuffled
const values = [];
for (let r = 0; r < 4; r++) values.push({ r, k: "reach", v: true }, { r, k: "reach", v: false }, { r, k: "plan", v: 1 }, { r, k: "plan", v: 2 }, { r, k: "plan", v: 3 });
for (let i = values.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [values[i], values[j]] = [values[j], values[i]]; }
const enc = await sdk.encrypt({ values: values.map((x) => x.k === "reach" ? { type: "ebool", value: x.v } : { type: "euint8", value: BigInt(x.v) }), contractAddress: GAME, userAddress: account.address });
lap(`encrypted 20 values in one proof (${enc.inputProof.length} chars)`);
const pick = (r, k, v) => enc.encryptedValues[values.findIndex((x) => x.r === r && x.k === k && x.v === v)];

await send("newGame", []);
const id = await publicClient.readContract({ address: GAME, abi, functionName: "lastGameOf", args: [account.address] });
lap(`newGame #${id}`);
const plan = [[true, 2], [true, 3], [true, 1], [false, 1]];
for (let r = 0; r < 4; r++) {
  const rc = await send("playRound", [id, pick(r, "reach", plan[r][0]), pick(r, "plan", plan[r][1]), enc.inputProof]);
  lap(`round ${r + 1} mined, gas ${rc.gasUsed}`);
  const [haul, , , whisper, mine] = await publicClient.readContract({ address: GAME, abi, functionName: "guestHandles", args: [id] });
  const out = await sdk.decryption.decryptValues([haul, whisper, mine[r]].map((h) => ({ encryptedValue: h, contractAddress: GAME })));
  lap(`round ${r + 1} decrypted: event ${out[mine[r]]}, haul ${out[haul]}, leader ${out[whisper]}`);
}
process.exit(0);
