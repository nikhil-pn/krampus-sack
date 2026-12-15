import { defineChain, parseAbi } from "viem";
import { sepolia as viemSepolia } from "viem/chains";

export const SACK_ADDRESS = (process.env.NEXT_PUBLIC_SACK_ADDRESS || "0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F") as `0x${string}`;
/** Block of the contract's deployment: the hall of crowns reads events from here. */
export const SACK_DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_SACK_DEPLOY_BLOCK || "12340966");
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
  "function offerDuel(uint256 id, bytes32 trapIn, bytes32 treatIn, bytes proof)",
  "function recapHandles(uint256 id) view returns (bytes32 trap, bytes32 treat, bytes32 rank, bytes32 ambush)",
  "function dareHandles(uint256 challengeId) view returns (bytes32 trap, bytes32 treat)",
  "function acceptDuel(uint256 challengeId, bytes32 trapIn, bytes32 treatIn, bytes proof) returns (uint256)",
  "function cancelDuel(uint256 id)",
  "function duelPrizesOn(address, uint256 day) view returns (uint8)",
  "function voidDuel(uint256 challengeId)",
  "function duelOffered(uint256 id) view returns (bool)",
  "function settleDuel(uint256 challengeId, uint8 outcome, bytes decryptionProof)",
  "function duelInfo(uint256 challengeId) view returns (uint256 rival, uint8 state, uint8 outcome, bytes32 result)",
  "function challengeOf(uint256 id) view returns (uint256)",
  "function duelWins(address) view returns (uint256)",
  "function gameFlags(uint256 id) view returns (bool paid, bool tainted)",
  "event DuelForfeited(uint256 indexed challengeId, address winner)",
  "event GameStarted(uint256 indexed id, address indexed guest)",
  "event DuelAccepted(uint256 indexed challengeId, uint256 indexed rivalId, address challenger, address rival)",
  "event DuelSettled(uint256 indexed challengeId, uint256 indexed rivalId, uint8 outcome, address winner)",
  "event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat)",
  "event DuelOffered(uint256 indexed challengeId, address indexed challenger)",
  "event DuelCancelled(uint256 indexed challengeId)",
  "event DuelVoided(uint256 indexed challengeId, uint256 indexed rivalId)",
  // custom errors, so a revert reads as its name
  "error NotYourGame()",
  "error WrongStatus()",
  "error SackNotEmpty()",
  "error SackEmpty()",
  "error BadSeat()",
  "error NoSuchGame()",
  "error OwnSack()",
  "error DuelTaken()",
  "error SackPublic()",
  "error DuelPending()",
  "error EmptyProof()",
  "error NotOffered()",
  "error TooEarly()",
  "error AlreadyOffered()",
  "error TooLate()",
  "error WaitingForRival()",
]);

export const cusdtAbi = parseAbi(["function confidentialBalanceOf(address) view returns (bytes32)"]);

export const STATUS = ["none", "playing", "opened", "crowned"] as const;
export const DUEL_STATE = ["open", "live", "judged", "settled", "void", "cancelled"] as const;
/** A duel not judged this long after the rival accepted can be voided by anyone (seconds). */
export const DUEL_WINDOW = 6 * 3600;
/** Duel outcomes: 0 challenger won, 1 tie (Krampus's coin to the challenger), 2 rival won, 3 tie (coin to the rival). */
export const challengerWon = (outcome: number) => outcome === 0 || outcome === 1;
export const wasTie = (outcome: number) => outcome === 1 || outcome === 3;
export const DUEL_PRIZE = 30;
/** At most this many duel prizes are paid per address per day (later wins still count, unpaid). */
export const DUEL_PRIZES_PER_DAY = 5;
export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;
