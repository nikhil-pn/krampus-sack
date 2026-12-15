<div align="center">

<img src="web/src/app/icon.svg" width="72" alt="Krampus Sack logo: a gift sack" />

# Krampus Sack

**Every on-chain mystery box is already open. This sack isn't.**

A push-your-luck holiday gift game in which the sack, the elves' choices and every haul stay encrypted on-chain.<br />
Play the three FHE elves alone, or dare a friend to play your exact sealed sack: neither of you sees the other's haul,<br />
and the contract compares the two hauls under FHE and reveals only who won. Prizes are confidential cUSDT (ERC-7984).

**[Play it (no wallet needed)](https://krampus-sack.vercel.app)** · [Verify a game](https://krampus-sack.vercel.app/verify/1) · [A settled duel](https://krampus-sack.vercel.app/duel/1) · [For judges](JUDGE.md) · [On-chain proof](docs/PROOF.md) · [Verify it yourself](docs/VERIFY.md) · [Security](docs/SECURITY.md)

[![CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml/badge.svg)](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml)
[![Sepolia](https://img.shields.io/badge/Sepolia-v5_live-6b4fa0)](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052)
[![Sourcify](https://img.shields.io/badge/source-verified_on_Sourcify-2ea44f)](https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052)
[![Tests](https://img.shields.io/badge/tests-42_passing-2ea44f)](contracts/test/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

> [!IMPORTANT]
> **For judges: one minute.** The six criteria, one line each with evidence: [JUDGE.md](JUDGE.md).
>
> - **Live on Sepolia:** contract [`0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052), source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052). Site: https://krampus-sack.vercel.app (a burner wallet and test gas are set up for you).
> - **One transaction per round** resolves you and all three elves inside FHE. The elves read the encrypted hauls and aim Krampus at whoever leads, which can be you, and you can't see it coming.
> - **Duels:** a friend replays your exact sealed sack (same 16 ciphertexts, same elves). The hauls are compared with `FHE.gt`/`FHE.lt` and only the outcome is published, with a KMS proof checked on-chain. A dead heat is settled by Krampus's encrypted coin (`FHE.randEbool`), so a tie never leaks that the hauls were equal.
> - **Every game is recorded:** 6 games and 2 duels on this contract so far, each transaction linked in [PROOF.md](docs/PROOF.md). Any revealed game replays with **no wallet and no key**: `GAME=1 npx hardhat run scripts/verify.ts --network sepolia`.
> - **We attacked it ourselves:** 42 tests in CI, including a 15-test [attack suite](docs/SECURITY.md) (ACL leaks, handle injection, proof replay, gas side channels, cap dodging, replay forgery). The five weaknesses our suite and design review found are fixed in v4/v5.
> - **We left dares for you:** the lobby lists sacks our team already played and offered as duels. Accept one and duel a real player on their exact sealed sack, no second browser needed.
>
> **Demo video:** link added at submission · **X post:** link added at submission

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.** It is a hackathon entry on testnet only; prizes are test tokens with no value.

<p align="center">
<img src="docs/images/duel-invite.jpg" width="49%" alt="The lobby with a duel invite: play the exact same 16 sealed gifts against the same three elves" />
<img src="docs/images/bell-rang.jpg" width="49%" alt="A round reveal only the player can see: Krampus! Your bell rang. The elves' hauls stay hidden" />
</p>

<p align="center">
<a href="#krampus-sack-in-30-seconds">In 30 seconds</a> ·
<a href="#try-it">Try it</a> ·
<a href="#how-it-works">How it works</a> ·
<a href="#why-it-has-to-be-encrypted">Why encrypted</a> ·
<a href="#fairness-and-how-to-check-it">Fairness</a> ·
<a href="#live-on-sepolia">Live</a> ·
<a href="#security-we-attacked-it">Security</a> ·
<a href="#how-it-fits-the-judging-criteria">Judging criteria</a> ·
<a href="#repository">Repository</a>
</p>

## Krampus Sack in 30 seconds

- **A sack nobody can peek into.** 16 wrapped gifts, each an on-chain `FHE.randEuint8(16)` draw against published odds. Krampus hides in there, and every round there is more of him (2/16 → 5/16).
- **Four rounds, two hidden choices a round.** Reach or stay by the fire (bank your haul, +1 a round), and a bell plan: pull Krampus while holding your one bell and he is slipped back into the path of the elf you name. Nobody can tell whether a bell rang, or where he went.
- **Three elves that decide inside FHE.** Each has a hidden stop threshold, and they gang up on the leader, computed on encrypted hauls. If you are quietly ahead, you are the target.
- **Only the winner is revealed.** An encrypted argmax picks the biggest haul; only the winning seat is made public and crowned with a KMS proof. Your haul is paid as confidential cUSDT, tripled if you win.
- **Duel a friend.** Share a link: your friend plays the same sealed sack against the same elves. The chain compares your two hidden hauls and publishes one thing: who won (+15 cUSDT).
- **Prove it was fair.** After a game, publish its full history and replay it in the browser or a terminal: every draw, every elf move, every haul must match the chain.

## Try it

### 1. Solo: you against three FHE elves (about 3 minutes)

1. Open https://krampus-sack.vercel.app and wait for "Your 20 moves are sealed and ready" (about 30 s, once). Click **Fill a new sack**.
2. Play 4 rounds: **Reach** or **Stay**, and pick an elf for your bell. Each round is one transaction plus a private decrypt that only your key can do.
3. **Open the sack.** The winner is crowned on-chain with a KMS proof, and your cUSDT stocking is decrypted for you only.
4. **Reveal and verify this sack.** The verify page decrypts the whole history and replays it: "Fair: replay matches the chain".

### 2. Duel a friend on the same sealed sack (two browsers)

1. After you fill a sack, click **Offer and copy link** in the side panel. That sends `offerDuel` (duels are opt-in: nobody can attach a duel to a sack you didn't offer) and copies `/?duel=<your game id>`. Open it in another browser or on a phone.
2. Your friend clicks **Accept the duel** and plays the exact same 16 encrypted gifts against the same three elves.
3. When both sacks are open, the contract has already compared the two hauls under FHE (a tie goes to Krampus's encrypted coin). Either browser fetches the KMS proof and settles the duel; the result shows on both screens and on `/duel/<id>`.
4. Both sacks stay sealed (reveal is locked) until the duel is settled. If the rival walks away, the challenger can void the duel one hour after the rival started (`voidDuel`) and reveal their own game.

**No friend at hand?** The lobby lists **open dares**: sacks our team played and offered. Accept one and you duel a real player on their exact sealed sack.

### 3. Verify any revealed game from a terminal (no wallet, no key)

```bash
git clone https://github.com/nikhil-pn/krampus-sack && cd krampus-sack/contracts && npm ci
GAME=1 npx hardhat run scripts/verify.ts --network sepolia
# → slot-by-slot table, the elves' thresholds, hauls (contract vs replay), and
#   "verdict: FAIR: every draw, elf move, bell plan and haul matches the published rules"
```

It public-decrypts the history through the Zama relayer with your own RPC (set `SEPOLIA_RPC_URL`) and runs the same rules file the tests use (`contracts/shared/replay.ts`). More ways to check in [docs/VERIFY.md](docs/VERIFY.md).

## How it works

```
fill            newGame()            16 × FHE.randEuint8(16) + 3 elf thresholds FHE.randEuint8(8)+6       ~8.3M gas
   or           acceptDuel(id)       reuse that game's 16 draw handles and elf thresholds (duel)        ~6.4M gas
round × 4       playRound(id, reach, plan, proof)   guest + 3 elves, leader argmax, elf whisper            ~9.4M gas
open            openSack(id)         encrypted argmax → winner public-decryptable; confidential payout  ~1.9M gas
crown           crown(id, seat, kmsProof)            FHE.checkSignatures, once per game                 ~0.4M gas
duel            (2nd openSack judges it)  FHE.gt / FHE.eq of the two hauls → outcome public-decryptable
                settleDuel(id, outcome, kmsProof)    FHE.checkSignatures, prize to the winner
reveal (opt-in) revealSack(id)       full history + elf thresholds + final hauls public-decryptable     ~6.7M gas
```

**Rules.** Gifts: coal 0, small +2, big +5, jackpot +15. A slot is Krampus when its draw `r < 2 + round`; otherwise
coal up to 5, small 6–10, big 11–14, jackpot 15. Pull Krampus without a bell and he takes your whole haul. Staying is
permanent and earns +1 a round. Ties go to the earlier seat (the guest wins ties).

**The elves.** After your draw each round, the contract takes an encrypted argmax of all four hauls. Each elf reaches
while its haul is below its hidden threshold (6–13) and aims its bell at the leader's next slot: `d = (leader + 4 − seat) mod 4`,
and the leader itself throws Krampus out (plan 4). The elves read hauls, not stays: your stay is encrypted even from
their logic, so an elf may waste its bell on the seat of someone who already left the table. That is the reward for staying.

**Payouts.** Your haul is paid at `openSack` as a confidential ERC-7984 transfer: ×3 if you won, ×1 if you didn't,
selected under FHE from the encrypted winner. The amount stays private because your haul does (revealing the sack
publishes it). Paid games are capped at 10 per address per day, counted by the day the sack was filled.

**Duels.** `acceptDuel(id)` creates a game whose 16 draws and elf thresholds are the *same ciphertext handles* as game
`id` (one rival per sack; a rival's game can't be duelled again; a revealed sack can't be duelled). The second
`openSack` of the pair computes `FHE.select(gt(a,b), 0, select(eq(a,b), 1, 2))` and makes only that publicly decryptable.
`settleDuel` checks the KMS proof and pays the winner 15 cUSDT. The rival's own game pays nothing at `openSack`: the
challenger has already seen four of its draws, so if both were the same person on two addresses they could farm a
near-perfect payout. Paid only through the duel prize, the leak is worth nothing.

## Why it has to be encrypted

The judging question is "would the game break if this were public?". The adversary is **the player** (and anyone
reading the chain). The elves are FHE code; hiding things from *you* is the point.

| If this were public… | …the game breaks | How it stays private |
|---|---|---|
| the sack | you read storage, see where Krampus is, and only reach when it is safe | 16 `euint8` ciphertexts from `FHE.randEuint8`; the contract computes on them blind |
| the elves' hauls and stop thresholds | you would know exactly when the elves stop, who leads, and when you are the target, so staying becomes arithmetic | hauls are `euint8`; `FHE.lt(haul, threshold)` per elf; the leader is an encrypted argmax; you get only a private "which elf leads" whisper |
| where a re-planted Krampus went | the targeted seat simply stays and dodges him | an **oblivious write**: every candidate slot is rewritten with `FHE.select`, only the chosen one becomes Krampus |
| your rival's haul in a duel | the second player knows exactly what to beat and when it is safe to stop | each haul is readable only by its own player; the comparison happens under FHE and only the outcome is decrypted |
| the shared duel sack | the rival would know every gift in advance | the rival's game reuses the challenger's draw handles, which stay contract-only; both reveals are locked until the duel settles |
| your stays and your payout | spectators read your strategy and your winnings | reach/stay is an encrypted input (every seat *looks* like it reached, at identical gas); the payout is an ERC-7984 transfer |

Losing leaks nothing: only the winning seat (and, in a duel, the outcome) is made publicly decryptable.

**Who can decrypt what (ACL).**

| Value | Contract | Guest | Public |
|---|---|---|---|
| sack slots, original draws | ✓ | – | only after the guest's `revealSack` |
| guest haul, bell, stay flag, own slot events | ✓ | ✓ | only after `revealSack` |
| elf hauls, thresholds, elf moves | ✓ | – | only after `revealSack` |
| elf whisper (which elf leads) | ✓ | ✓ | – |
| winning seat | ✓ | – | ✓ after `openSack` |
| duel outcome | ✓ | – | ✓ after both sacks are open |
| the other duellist's haul | ✓ | – | only if that player reveals, after settlement |
| payout amount | token | ✓ | – |

## Fairness, and how to check it

- **Randomness:** gifts and elf temperaments come from on-chain `FHE.randEuint8` with power-of-two bounds (16 and 8), so there is no modulo bias. The odds are contract constants and are printed on the site.
- **Winner and duel outcome:** both are computed under FHE and made publicly decryptable; anyone can fetch the KMS proof and call `crown` / `settleDuel`, which verify it with `FHE.checkSignatures`, once.
- **Full replay (opt-in):** `revealSack` makes every original draw, event, bell plan, the elves' thresholds and the final hauls publicly decryptable. The replay ([`shared/replay.ts`](contracts/shared/replay.ts), used by the tests, the verify page and the CLI verifier) re-derives every elf reach/stay from its threshold, checks every elf bell plan against the aim-at-the-leader rule, checks every event and all four hauls, and requires the replayed winner to equal the crowned one.
- **No house peeking:** the elves are not an off-chain bot. Their moves are computed inside FHE in the same transaction, so even the deployer cannot see them. There is no owner, admin, pause or withdraw function.

## Live on Sepolia

| | |
|---|---|
| KrampusSack v5 | [`0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052) (block 12339656) · [Sourcify](https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052) |
| Prize token | cUSDTMock (ERC-7984) [`0x4E7B06D78965594eB5EF5414c357ca21E1554491`](https://sepolia.etherscan.io/address/0x4E7B06D78965594eB5EF5414c357ca21E1554491), treasury funded with 1,000,000 test cUSDT |
| Games / duels | 6 games, 2 duels so far: every transaction in [docs/PROOF.md](docs/PROOF.md); live counters on the site's [Hall of crowns](https://krampus-sack.vercel.app/#hall) |
| Showcase | duel [/duel/1](https://krampus-sack.vercel.app/duel/1) (tie coin) · [/duel/3](https://krampus-sack.vercel.app/duel/3) (played in two browsers) · revealed game [/verify/1](https://krampus-sack.vercel.app/verify/1) |
| Earlier versions | v1–v4 and their games are recorded in [`contracts/deployments-public/`](contracts/deployments-public/) |

**Showcase: duel #1 on v5, a dead heat settled by an encrypted coin** (full log: [`sepolia-v5-duel-1.txt`](contracts/deployments-public/sepolia-v5-duel-1.txt)).
Both players made the same moves on the same sealed sack and ended on 17. Neither could read the other's haul; the chain only ever saw who won.

| Step | Call | Gas | Tx |
|---|---|---|---|
| Challenger fills sack #1 (16 encrypted gifts, 3 encrypted elves) | `newGame` | 8.62M | [0x29e744d4…](https://sepolia.etherscan.io/tx/0x29e744d45b1ed14bf3baf29d8ef0b8706ab183e4716e564065b653c96def4c8e) |
| Challenger offers it as a duel | `offerDuel` | 0.13M | [0xe44540fb…](https://sepolia.etherscan.io/tx/0xe44540fbda6206139ae0f8fcd3d085688e358ec35b3c5862b6e08186e0dd64e8) |
| Rival accepts: game #2 reuses all 16 sealed draw handles | `acceptDuel` | 6.45M | [0x9e20d697…](https://sepolia.etherscan.io/tx/0x9e20d69793057686bb3bc13974c455becffb30d88c41a1173fa40863e36c3ea6) |
| Round 1, each player: jackpot (15), seen only by its owner | `playRound` | 9.44M | [0xce7d8f1a…](https://sepolia.etherscan.io/tx/0xce7d8f1a4c6ea0888d6a4d505fbe0c36583b1b610a0873d14742ba0fd13d91d1) |
| Round 4, each player: stay by the fire (17) | `playRound` | 8.28M | [0x4ad071a3…](https://sepolia.etherscan.io/tx/0x4ad071a389d2601677edcc92b476693eaa1878c191f8ce10f3e34bbc8a82f00e) |
| Rival tries to user-decrypt the challenger's haul | (relayer) |  | denied by the ACL |
| Challenger opens and is crowned (beat the elves, paid ×3) | `openSack + crown` | 1.91M | [0x0df2c4b5…](https://sepolia.etherscan.io/tx/0x0df2c4b5c1b7f5e2541d8c40ed4a92726595f511824448d4907fbc2f32f7451c) |
| Rival opens: the contract compares 17 vs 17 under FHE | `openSack` | 1.15M | [0xbbf9147a…](https://sepolia.etherscan.io/tx/0xbbf9147afd2a601e207f59e3468108ffc83aaac5dd766c99da2bef546d1ffca4) |
| Tie, so Krampus's encrypted coin decides; KMS proof checked, 15 cUSDT paid | `settleDuel` | 1.61M | [0xda99c676…](https://sepolia.etherscan.io/tx/0xda99c67683b91ffc2e2ac9e1ded763cd34afd9d8f4080687265deab9250270f4) |

Measured on Sepolia (Dec 2026): one FHE transaction 8–70 s depending on load, a user decrypt 3–6 s, a public decrypt ~3 s;
the one-off 20-value input encryption 20–40 s, done in the background before play.

## Security: we attacked it

Full report in [docs/SECURITY.md](docs/SECURITY.md); the attacks are tests in [`contracts/test/Attack.ts`](contracts/test/Attack.ts) and run in CI.

| Attack | What stops it | Test |
|---|---|---|
| Read the sack from raw storage (`eth_getStorageAt`) | storage holds only handles; nothing but the winner is publicly decryptable before `revealSack` | `DEFENCE: raw storage only holds handles…` |
| Pass the sack's own ciphertexts (a slot, an elf threshold, an elf haul) as your "move" so `FHE.allow(plan, guest)` hands them back | an empty proof is refused (`EmptyProof`); a real proof that doesn't contain the handle fails `FHE.fromExternal` | `DEFENCE: empty-proof injection…` |
| Send a move as the public `asEbool(true)` handle so everyone sees it (found by the suite, **fixed in v4**) | `playRound` requires an input proof | `DEFENCE (fixed in v4): a move can't go in the clear…` |
| Reuse game A's KMS proof to crown game B | proofs are bound to the winner handle | `DEFENCE: a KMS proof is bound to its game's winner handle` |
| Tell who stayed from the gas used | reach and stay, and every bell plan, cost identical gas | `DEFENCE: no gas side channel…` |
| Bank finished games and open them on a later day to dodge the daily cap (found, **fixed in v4**) | the cap counts the day the sack was filled | `DEFENCE (fixed in v4): banking…` |
| Duel yourself from a second address, knowing four of the draws, for a big payout (found, **fixed in v5**) | a rival's game is paid only through the duel prize | `the rival's own sack pays nothing at open…` |
| Accept your own duel, duel a rival's game, duel a revealed sack, settle with a forged outcome | `OwnSack`, `DuelTaken`, `SackPublic`, `FHE.checkSignatures` | `Duel.ts` guards |
| Forge a history that the verify page accepts | the replay re-derives elf moves and checks every event and haul | `DEFENCE: the replay rejects forged histories…` |
| Overflow a haul or a payout | max haul 60 < 256; max payout 180 cUSDT fits `euint64` | `DEFENCE: hauls cannot wrap…` |

Known, accepted limits (testnet): the daily cap is per address, so fresh burners get around it; an under-funded treasury
would pay an encrypted 0; the faucet is rate-limited per address, per IP and by a shared on-chain budget, but can still be
spent by a determined bot. Details and the reasoning in [docs/SECURITY.md](docs/SECURITY.md).

## How it fits the judging criteria

One line per criterion, with evidence, in [JUDGE.md](JUDGE.md).

| Criterion | In one line |
|---|---|
| Gameplay & UX | Push-your-luck with a targeted bell and elves that hunt the leader; a **duel mode** against a real person on the same sealed sack; one transaction per round, no wallet popups, private reveal animations, a live Hall of crowns. |
| Confidentiality design | The game breaks if any of it is public (table above): sealed sack, oblivious re-plant, encrypted elf decisions, winner-only reveal, duel hauls compared under FHE with only the outcome decrypted. |
| Fairness | On-chain `FHE.randEuint8`, published odds, KMS-verified crown and duel outcome, opt-in full replay in the browser and from a terminal with no key. |
| Functionality | Live on Sepolia, solo games and duels played from the CLI and the browser; every transaction in [PROOF.md](docs/PROOF.md). |
| Demo | A real-person video (link above) showing a live round, the private-vs-public panels, a duel and the verify page. |
| Code quality | 42 tests in CI (game rules, payouts, ACL, randomized replays, duels, a 15-test attack suite); one shared rules file for tests, verify page and CLI; source verified on Sourcify. |

## How it is built

**One transaction per round.** `playRound` resolves the guest and all three elves: reach/stay, the Krampus check, the
bell, the gift tier and value, the haul update and the oblivious re-plant into up to 3 slots ahead, plus the encrypted
leader between the guest and the elves and the elf whisper after them. That is about 150 FHE operations, under the
per-transaction HCU limits (20M total, 5M depth), and ~9.4M gas on Sepolia (the attack suite checks every function
against the 16.78M per-transaction gas cap).

**The move bundle: encrypt once, play four rounds.** Encrypting an input takes 8–25 s, too slow for every click. Before
the game, the browser encrypts all 20 possible moves (each round: reach, stay, bell plans 1–3) in one proof, shuffled
with `crypto.getRandomValues` so a handle's position says nothing about its value. Each round then costs one
transaction plus a ~5 s private decrypt.

**No wallet popups.** A burner key lives in the browser; `/api/drip` tops it up with test gas (sized to the current gas
price, rate-limited per address, per IP and by a shared on-chain budget). The SDK's EIP-712 decrypt permit is signed
silently by the burner.

**"Your eyes only" vs "what the chain sees".** The side panel shows your values next to the ciphertext handles the chain
holds, and every transaction is listed with a one-line note on what was and wasn't revealed.

## Repository

```text
contracts/
  contracts/KrampusSack.sol      the game: sack, elves, payouts, duels (one contract, no owner)
  contracts/mocks/…              ERC-7984 test token (local tests only)
  shared/replay.ts               clear-text rules replay: tests, verify page, CLI verifier
  test/KrampusSack.ts            game rules, payouts, ACL, randomized replays (14)
  test/Duel.ts                   duels (10)
  test/Attack.ts                 attack suite (15)
  scripts/deploy.ts              deploy + fund the cUSDT treasury
  scripts/smoke.ts               a full solo game on Sepolia with a timed proof log
  scripts/duel.ts                a full duel on Sepolia between two wallets
  scripts/verify.ts              verify any revealed game, no wallet or key
  deployments-public/            every deployment and every logged game (v1–v5)
web/                             Next.js 16 + @zama-fhe/sdk 3.9.2 + viem
  src/lib/game.ts                the move bundle, transactions, decrypts, duels
  src/components/Game.tsx        the table, rounds, duel invites and results
  src/components/Verify.tsx      browser replay of a revealed game
  src/components/Duel.tsx        the public duel page
  src/components/Hall.tsx        live counters from contract events
  src/app/api/drip               gas faucet for burners
  src/app/api/relayer            relayer proxy (from the official SDK example)
docs/                            PROOF, VERIFY, SECURITY, video script, X thread, form answers
JUDGE.md                         the six criteria, one line each with evidence
```

## Reproduce it, step by step

```bash
# 1. tests (FHEVM mock, no network): 42 passing in ~2 min
cd contracts && npm ci && npx hardhat test

# 2. deploy your own on Sepolia and fund its treasury
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/deploy.ts --network sepolia

# 3. play a full solo game and a full duel from the CLI (timed proof logs)
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/smoke.ts --network sepolia
DEPLOYER_PRIVATE_KEY=0x… RIVAL_PRIVATE_KEY=0x… npx hardhat run scripts/duel.ts --network sepolia

# 4. verify any revealed game (no key)
GAME=<id> npx hardhat run scripts/verify.ts --network sepolia

# 5. the web app
cd ../web && npm ci
DRIP_PRIVATE_KEY=0x… NEXT_PUBLIC_SACK_ADDRESS=0x… NEXT_PUBLIC_SACK_DEPLOY_BLOCK=… npm run dev   # http://localhost:3460
```

## Known constraints

- The elves are on-chain FHE bots, not people; the human-vs-human mode is the duel (asynchronous, same sack).
- `revealSack` is opt-in and also publishes that game's bell plans and final haul, which makes the payout derivable. If it is never called, only the winning seat is public.
- The challenger in a duel has seen what their own seat drew; that only helps the rival if the two collude, and then the only thing at stake is the duel prize (see Duels above).
- Paid games are capped per address, and burners are free, so the cap is a speed bump on testnet, not sybil resistance. A mainnet version would use stakes (below).
- The burner key sits in `localStorage` (the site sends `X-Frame-Options: DENY`); treat it as a testnet toy wallet.

## Roadmap to mainnet

- **Staked duels:** both players escrow cUSDT with `confidentialTransferFrom`; the winner takes the pot. Collusion and sybils then net zero, and the house prize goes away.
- **Seasons:** a weekly sealed sack everyone can duel, with an encrypted running best (`FHE.max`) and only the champion revealed.
- **Real treasury accounting:** a public liability counter against the funded amount, so an empty treasury is reported without leaking any payout.

## Hackathon notes

Built for the Zama Developer Program Mainnet Season 5, "Confidential Gaming", 11–15 Dec 2026.
- v1 (11 Dec): the game, verify page, burner + drip, move bundle.
- v2–v3 (15 Dec): the winner's payout tripled under FHE; elves aim Krampus at the encrypted leader; reveal publishes thresholds and hauls; Sourcify verification; faucet fix.
- v4–v5 (15 Dec): duels on the same sealed sack; the attack suite and its fixes (input proof required, cap by fill day, rival paid only through the duel); the no-key CLI verifier; CI; Hall of crowns.

## License

MIT
