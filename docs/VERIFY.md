# Verify it yourself

Four independent checks, from "one click" to "trust nothing we host".

## 1. The verify page (one click)

Open `https://krampus.exprmnts.fun/verify/<game id>` for any game whose guest pressed **Reveal and verify this sack**
(revealed games are marked in [PROOF.md](PROOF.md)). The page public-decrypts the game's history through
the Zama relayer (the SDK checks the KMS signatures on every value) and replays it with
[`shared/replay.ts`](../contracts/shared/replay.ts):

- every one of the 16 events must match what the published rules give for the decrypted draw;
- every elf reach/stay is re-derived from that elf's revealed hidden threshold and, since v7, the top haul (an elf
  behind the leader keeps reaching);
- every elf bell plan must aim at the target the rules pick (the leader after the guest's draw, ties to the later seat);
- all four replayed hauls must equal the hauls the contract held, and the replayed winner must equal the crowned seat;
- the hiding places must match the draws (`checkLayout`): the guest's gift in the trap's round was drawn as 0
  (Krampus in any round), the one in the treat's round as 15 (the jackpot), and the two rounds differ. The page says who
  chose them: the house (FHE random) or, in a dare, the other player.

Below the verdict, **The story of the night** retells the replay in plain sentences: where Krampus and the jackpot hid,
who found the jackpot, who pulled Krampus, whose bell rang, which seat's gift he was slipped into, and what happened
there (pulled with no bell, caught by another bell, or wasted on a seat already by the fire).

## 2. The terminal verifier (no wallet, no key, your own RPC)

```bash
git clone https://github.com/nikhil-pn/krampus-sack && cd krampus-sack/contracts && npm ci
SEPOLIA_RPC_URL=<your RPC> GAME=<id> npx hardhat run scripts/verify.ts --network sepolia
```

It reads the contract address from `deployments-public/sepolia.json`, prints the game and its dare (if any),
public-decrypts the history, prints a slot-by-slot table (draw, event, expected, haul after, re-plants), the elves'
thresholds, the hauls (contract vs replay), the hiding places with who chose them and whether the draws match, and a
verdict. Nothing is signed; no key is needed.

Games on earlier contracts: `DEPLOYMENT=v6 GAME=<id> …` reads that contract's address from
`deployments-public/sepolia-v6.json`, but the replay uses the rules in the current `shared/replay.ts`, and the rules
changed between versions. v6 elves did not keep reaching while behind the leader, so a v6 game can show a mismatch under
v7 rules. Replay an older game at the commit of its version, where `sepolia.json` still points at that contract:
`git checkout f1c5da7` for v6, `git checkout cabe7b7` for v4 (v1–v4 also sent ties to the guest; contracts before v6 have
no hiding places, and the verifier skips that check for them).

## 3. The bytecode matches the source

The live contract (v7) is verified on Sourcify and Blockscout. `bytecodeHash` is `none`, so Sourcify reports "match"
rather than "exact_match" (an exact match needs the metadata hash in the bytecode). It is not verified on Etherscan.
- https://repo.sourcify.dev/11155111/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F
- https://eth-sepolia.blockscout.com/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F?tab=contract

To rebuild it yourself: `cd contracts && npm ci && npx hardhat compile` (solc 0.8.27, cancun, viaIR, 800 runs).

## 4. Read the chain directly

Everything the game publishes is an event or a view on the contract
([Etherscan](https://sepolia.etherscan.io/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F), deployed at block 12340966):

| What | Where |
|---|---|
| a game was filled / a round played | `GameStarted`, `RoundPlayed` (no outcome in them) |
| the winner handle, and whether the game was paid | `SackOpened(id, guest, winnerHandle, paid)` |
| the crowned seat (KMS-verified) | `Crowned(id, guest, winnerSeat)` |
| a dare sealed / cancelled / accepted (and sealed back) / judged / settled / voided / won by forfeit | `DuelOffered`, `DuelCancelled`, `DuelAccepted`, `DuelJudged(resultHandle)`, `DuelSettled(outcome, winner)`, `DuelVoided`, `DuelForfeited(winner)` |
| a game's full history became public | `SackRevealed` |
| whether a sack took a paid slot at fill, and whether its crown is tainted | `gameFlags(id) → (paid, tainted)` |
| the handles behind a game | `historyHandles(id)`, `seatHandles(id)`, `winnerHandle(id)`, `recapHandles(id)` (trap, treat, rank, ambush), `duelInfo(challengeId)`, `dareHandles(challengeId)` |
| per-address tallies | `crowns(address)` (tainted crowns are not counted), `duelWins(address)` (forfeits included), `duelPrizesOn(address, day)` (dare prizes paid that day, at most 5) |

Anyone can public-decrypt a handle that the contract made publicly decryptable (the winner, a dare result, a revealed
history and its hiding places) with the Zama relayer SDK. The KMS proof can be checked on-chain by calling `crown` /
`settleDuel`, which revert on a wrong value.

## What you cannot verify, by design

Until a guest reveals their sack, nobody can decrypt its draws, the elves' hauls and thresholds, where Krampus went, or
(before `openSack`) where the guest's own Krampus and jackpot hide. In a dare, only the player who sealed a layout can
read it before the other player's sack is open. That covers the guest, the other duellist,
spectators and the deployer. That is the point of the game. The KMS proof on the crown and on a dare outcome is what
makes those two public facts trustworthy without revealing anything else.

The replay is only as good as its decryption source: it accepts any self-consistent history it is handed. The browser
page relies on the SDK's KMS signature checks, with an RPC and code served by the site. The terminal verifier lets you
bring your own RPC.
