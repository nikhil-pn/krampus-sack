# Verify it yourself

Four independent checks, from "one click" to "trust nothing we host".

## 1. The verify page (one click)

Open `https://krampus-sack.vercel.app/verify/<game id>` for any game whose guest pressed **Reveal and verify**. The
page public-decrypts the game's history through the Zama relayer (the SDK checks the KMS signatures on every value)
and replays it with [`shared/replay.ts`](../contracts/shared/replay.ts):

- every one of the 16 events must match what the published rules give for the decrypted draw;
- every elf reach/stay is re-derived from that elf's revealed hidden threshold;
- every elf bell plan must aim at the target the rules pick (the leader after the guest's draw, ties to the later seat);
- all four replayed hauls must equal the hauls the contract held, and the replayed winner must equal the crowned seat.

## 2. The terminal verifier (no wallet, no key, your own RPC)

```bash
git clone https://github.com/nikhil-pn/krampus-sack && cd krampus-sack/contracts && npm ci
SEPOLIA_RPC_URL=<your RPC> GAME=<id> npx hardhat run scripts/verify.ts --network sepolia
```

It reads the contract address from `deployments-public/sepolia.json`, prints the game and its duel (if any),
public-decrypts the history, prints a slot-by-slot table (draw, event, expected, haul after, re-plants), the elves'
thresholds, the hauls (contract vs replay) and a verdict. Nothing is signed; no key is needed.

Games on earlier contracts: `DEPLOYMENT=v4 GAME=<id> …` reads `deployments-public/sepolia-v4.json`. v1–v4 used an
earlier elf-target rule (ties went to the guest), so check those games out at the commit of that version
(v4: `git checkout cabe7b7`).

## 3. The bytecode matches the source

The live contract is verified on Sourcify (creation and runtime bytecode both match; `bytecodeHash` is `none`, so
Sourcify reports "match" rather than "exact_match"):
- https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052

To rebuild it yourself: `cd contracts && npm ci && npx hardhat compile` (solc 0.8.27, cancun, viaIR, 800 runs).

## 4. Read the chain directly

Everything the game publishes is an event or a view on the contract
([Etherscan](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052)):

| What | Where |
|---|---|
| a game was filled / a round played | `GameStarted`, `RoundPlayed` (no outcome in them) |
| the winner handle, and whether the game was paid | `SackOpened(id, guest, winnerHandle, paid)` |
| the crowned seat (KMS-verified) | `Crowned(id, guest, winnerSeat)` |
| a duel offered / accepted / judged / settled / voided | `DuelOffered`, `DuelAccepted`, `DuelJudged(resultHandle)`, `DuelSettled(outcome, winner)`, `DuelVoided` |
| a game's full history became public | `SackRevealed` |
| the handles behind a game | `historyHandles(id)`, `seatHandles(id)`, `winnerHandle(id)`, `duelInfo(challengeId)` |

Anyone can public-decrypt a handle that the contract made publicly decryptable (the winner, a duel result, a
revealed history) with the Zama relayer SDK, and check the KMS proof on-chain by calling `crown` / `settleDuel`
(they revert on a wrong value).

## What you cannot verify, by design

Until a guest reveals their sack, nobody (the guest, the other duellist, spectators or the deployer) can decrypt its
draws, the elves' hauls and thresholds, or where Krampus went. That is the point of the game. The KMS proof on the
crown and on a duel outcome is what makes those two public facts trustworthy without revealing anything else.
