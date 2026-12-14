import { defineChain, parseAbi } from "viem";
import { sepolia as viemSepolia } from "viem/chains";

export const SACK_ADDRESS = (process.env.NEXT_PUBLIC_SACK_ADDRESS || "0x3204575456Ec1bd0d6f8183632E9746B0B80F835") as `0x${string}`;
export const CUSDT_ADDRESS = "0x4E7B06D78965594eB5EF5414c357ca21E1554491" as const;
export const RPC_URL = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
export const EXPLORER = "https://sepolia.etherscan.io";

export const sepolia = defineChain({ ...viemSepolia, rpcUrls: { default: { http: [RPC_URL] } } });

export const sackAbi = parseAbi([
  "function newGame() returns (uint256)",
  "function playRound(uint256 id, bytes32 reachIn, bytes32 planIn, bytes proof)",
  "function openSack(uint256 id)",
  "function crown(uint256 id, uint8 winnerSeat, bytes decryptionProof)",
  "function revealSack(uint256 id)",
  "function lastGameOf(address) view returns (uint256)",
  "function crowns(address) view returns (uint256)",
  "function gamesPlayed(address) view returns (uint256)",
  "function gameCount() view returns (uint256)",
  "function gameInfo(uint256 id) view returns (address guest, uint8 status, uint8 round, uint8 winnerSeat, bool sackRevealed, uint64 startedAt)",
  "function guestHandles(uint256 id) view returns (bytes32 haul, bytes32 bell, bytes32 active, bytes32 whisper, bytes32[4] myEvents)",
  "function winnerHandle(uint256 id) view returns (bytes32)",
  "function historyHandles(uint256 id) view returns (bytes32[16] origin, bytes32[16] events, bytes32[16] plans)",
  "function seatHandles(uint256 id) view returns (bytes32[4] threshold, bytes32[4] haul)",
  "event GameStarted(uint256 indexed id, address indexed guest)",
  "event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat)",
]);

export const cusdtAbi = parseAbi(["function confidentialBalanceOf(address) view returns (bytes32)"]);

export const STATUS = ["none", "playing", "opened", "crowned"] as const;
export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;
