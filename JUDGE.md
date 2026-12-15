# JUDGE.md: the judging criteria, and where the evidence is

Everything below runs on **Sepolia**. Nothing here needs a wallet or a key: the site at https://krampus.exprmnts.fun
(mirror: https://krampus-sack.vercel.app) makes a burner wallet in your browser and drips it test gas, so there are no
popups. Contract v7: [`0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F`](https://sepolia.etherscan.io/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F),
source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F) and
[Blockscout](https://eth-sepolia.blockscout.com/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F?tab=contract).
Every transaction: [docs/PROOF.md](docs/PROOF.md).
<!-- TODO(main): add "The 3-minute video: <link>." here -->

**Krampus Sack in one line:** a push-your-luck gift game where the sack, the elves' moves and every haul stay encrypted
on-chain; your four gifts hide a sure Krampus and a jackpot nobody can see, and in a sealed dare you and a friend
each choose where they hide in the other's sack.

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

## The fastest way to check it (5 minutes)

1. **Solo.** Open the site and click **Fill a new sack**. Play 4 rounds (one transaction each), then **Open the sack**:
   the winner is crowned with a KMS proof, and your private recap shows where Krampus and the jackpot were hiding.
2. **A dare, alone.** In the lobby, accept one of the **open dares**: you pick where Krampus and the jackpot hide in that
   sack, and you play yours against the layout its owner sealed. The other side is our lobby keeper, a script that plays
   a simple policy (see [README](README.md#2-dare-a-friend-two-browsers-or-a-phone)). When both sacks are open the dare
   is judged under FHE and settled on screen. With a second browser you can play both sides yourself instead.
3. **Verify.** Press **Reveal and verify this sack** for the replay and the story of the night, or run the terminal
   verifier with no key: `GAME=<id> npx hardhat run scripts/verify.ts --network sepolia`.

## Gameplay & UX
*Is the game fun and intuitive? Does it make working with encrypted state feel simple?*

| Claim | Evidence |
|---|---|
| Real decisions every round: your four gifts always hide a sure Krampus and a jackpot you can't see (an elf's bell can still drop Krampus on top of the jackpot), so the bell (aimed at an elf you choose) and the moment you stay matter | [How it works](README.md#how-it-works); the next-gift odds on the table come from your own decrypted events |
| Elves with hidden temperaments that gang up on the leader and keep reaching while they are behind (v7, after a blind playtester called the v6 elves soft) | `playRound` in [`KrampusSack.sol`](contracts/contracts/KrampusSack.sol); test `v7 elves chase the leader…` |
| **Symmetric sealed dares** against a real person: each of you hides Krampus and the jackpot in the other's sack, and you play the same sack at the same time | [Try it: dare a friend](README.md#2-dare-a-friend-two-browsers-or-a-phone); test `v7 symmetric dare…` in [`Dare.ts`](contracts/test/Dare.ts) |
| Payoff moments after the game: a private recap (where they hid, your place, which rounds an elf ambushed you) and the story of the night on the verify page | the result screen; `/verify/<id>` |
| Encrypted state feels simple: no wallet popups (a burner, a gas drip, a silent decrypt permit), all 20 possible moves sealed in one shuffled proof so each round is one click and one transaction, and a "Your eyes only" vs "What the chain sees" panel throughout | [How it is built](README.md#how-it-is-built) |
| A visitor alone can usually find a dare to accept: a keeper script keeps up to three open | [`scripts/keeper.ts`](contracts/scripts/keeper.ts); its games are marked in [PROOF.md](docs/PROOF.md) |

## Confidentiality design
*What stays encrypted, and does it matter? Would the game break if the state were public?*

| If this were public… | …the game breaks | Evidence |
|---|---|---|
| the sack | you only reach when it is safe | 16 `euint8` from `FHE.randEuint8(16)`; test `DEFENCE: raw storage only holds handles…` |
| your hiding places | you stay before your Krampus and reach for your jackpot | drawn in FHE, all four gifts rewritten with `FHE.select` (`_hide`); test `the recap is private…` |
| a dare layout | the dare is solved | two encrypted inputs per side; each opens to its target only at their own `openSack`; tests `the rival learns the challenger's hiding places only when their own sack is open…`, `v7 symmetric dare…` |
| the elves' hauls and thresholds | staying becomes arithmetic; you'd see you are the target | `FHE.lt` per elf, encrypted argmax; test `DEFENCE: the guest cannot user-decrypt…` |
| where a re-planted Krampus went | the target dodges | oblivious write over the next 3 slots (`_replant`) |
| a rival's haul | you'd know exactly what to beat | compared under FHE, only the outcome decrypted; test `neither duellist can decrypt the other's haul` |
| stays and payouts | spectators read your strategy and winnings | encrypted inputs at identical gas (test `DEFENCE: no gas side channel…`); ERC-7984 transfers |

Only the winning seat and the dare outcome are ever decrypted, unless a player chooses to reveal their sack. The full
table and the ACL (who can decrypt what) are in the [README](README.md#why-it-has-to-be-encrypted).

## Fairness
*Where the game involves chance, is randomness generated onchain and can players verify the outcome?*

| Claim | Evidence |
|---|---|
| On-chain randomness: `FHE.randEuint8(16)` per gift and `(8)` per elf temperament (power-of-two bounds, no bias); the house hiding places use one 8-bit draw mod 12, a stated 0.3-point bias; `FHE.randEbool` settles a dare tie | [Fairness](README.md#fairness-and-how-to-check-it) |
| Nothing is chosen after the fact: a dare is sealed before round 1, and a sack's paid slot is taken when it is filled | tests `FIXED J3…`, `FIXED J4…` in [`Fixes.ts`](contracts/test/Fixes.ts) |
| A fair dare: each side faces a layout chosen by the other (in v6 a blind review found one layout made dares about 60/40; v7 made them symmetric) | [SECURITY.md: fixed in v7](docs/SECURITY.md#found-by-an-independent-review-of-v6-fixed-in-v7) |
| Winner and dare outcome are decrypted with KMS proofs checked on-chain by `FHE.checkSignatures`, once | test `DEFENCE: a KMS proof is bound to its game's winner handle…`; `settle guards…` in [`Duel.ts`](contracts/test/Duel.ts) |
| Anyone can replay a revealed game, in the browser **and** in a terminal with their own RPC and no key, re-deriving every elf move and checking the hiding places (`checkLayout`) | [docs/VERIFY.md](docs/VERIFY.md), [`scripts/verify.ts`](contracts/scripts/verify.ts), [`shared/replay.ts`](contracts/shared/replay.ts) |

## Functionality
*Does the game work end-to-end on Sepolia? Can a full round be played and verified?*

| Claim | Evidence |
|---|---|
| Live on Sepolia v7 with a funded treasury (1,000,000 test cUSDT) | [`deployments-public/sepolia.json`](contracts/deployments-public/sepolia.json), [Live on Sepolia](README.md#live-on-sepolia) |
| Full solo games and dares played on v7 from the CLI and the browser: filled, played, opened, crowned, settled and revealed<!-- counts:start -->. On v7 so far: 26 games from 17 addresses, 12 crowned (guest 4, elves 8), 7 revealed for public replay, 5 dares accepted (4 settled), 3 more open and waiting for a rival, 122 transactions as of block 12342332.<!-- counts:end --> | [docs/PROOF.md](docs/PROOF.md) (generated from the contract's events by [`scripts/proof.ts`](contracts/scripts/proof.ts)); CLI logs in [`deployments-public/`](contracts/deployments-public/); one v7 dare, step by step with each transaction, in the [README](README.md#live-on-sepolia) ([log](contracts/deployments-public/sepolia-v7-duel-3.txt)) |
| Every transaction stays under the EIP-7825 per-transaction gas cap on Sepolia: on v7 the largest is `newGame` at up to 10.67M of 16.78M (64%), a round is 8.4–10.1M, `acceptDuel` 9.61M | the CLI logs in [`deployments-public/`](contracts/deployments-public/) print each transaction's gas; test `DEFENCE: every transaction fits under the EIP-7825 per-tx gas cap…` |
| Seven versions deployed during the event; each earlier contract and its games are kept | [versions table](README.md#live-on-sepolia) |

## Demo quality
*How effectively does the 3-minute video communicate the game?*

A real-person video with a real voice, under 3 minutes: a dare sealed both ways (desktop and phone), a live round with
the bell, the verdict on both screens, each recap saying where the other player hid Krampus, and the story of the night.
Script: [docs/VIDEO-SCRIPT.md](docs/VIDEO-SCRIPT.md).
<!-- TODO(main): add the video link here -->

## Code quality
*Is the code clean, well-tested, and documented?*

| Claim | Evidence |
|---|---|
| One contract (786 lines, NatSpec, custom errors, no owner or admin keys); 19,239 bytes of runtime code | [`KrampusSack.sol`](contracts/contracts/KrampusSack.sol) |
| **60 tests in CI**, 44 of them attacks or guards: ACL, input-proof injection, out-of-order calls, KMS proof binding, overflow, gas side channel, gas cap, replay forgery, economic exploits, dare guards | [CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml), [`contracts/test/`](contracts/test/), [SECURITY.md: the attack suite in numbers](docs/SECURITY.md#the-attack-suite-in-numbers) |
| One rules file shared by the tests, the verify page and the CLI verifier, so the replay judges see is the one the tests check | [`contracts/shared/replay.ts`](contracts/shared/replay.ts) |
| Source verified on Sourcify (match) and Blockscout | links at the top |
| Docs for people and coding agents | [README](README.md), [AGENTS.md](AGENTS.md), [AI_USAGE.md](AI_USAGE.md), [docs/](docs/) |

## Form extras

| Requirement | Where |
|---|---|
| ERC-7984 confidential token | payouts and dare prizes are `confidentialTransfer`s of cUSDTMock; the payout is computed under FHE (×3 or ×1 selected from the encrypted winner; the multiplier is public once the winner is crowned, the amount stays private because the haul does) |
| Only the right players can decrypt the values relevant to them | the [ACL table](README.md#why-it-has-to-be-encrypted). Tests show: the guest can't read the sack or the elves; a stranger can't read the guest; duellists can't read each other's hauls; the hiding places and recap open to the guest only at `openSack`; a sealed layout opens to its target only at their own `openSack` |
| Walks the player through the flow | one button per step, a waiting line that scrolls into view and says what is happening on-chain, and a transaction log with what was and wasn't revealed |
| Replayability | the hiding places change every sack, sealed dares against real players, open dares in the lobby, a Hall of crowns |
| A game that could not exist on a transparent chain | every row of the confidentiality table above |
| Disclaimer in the app and the README | site footer and README |

## What we found when we attacked it

We attacked our own contract first (15 attack tests, fixed in v4 and v5). Then blind AI review agents attacked v5 and
v6 with exploit tests and a clear-text simulation. Every finding but one was fixed in the next version, with a test
([`Fixes.ts`](contracts/test/Fixes.ts) re-runs the exploits; [`Dare.ts`](contracts/test/Dare.ts) covers the symmetric dare and the ambush bits):
- **On v5, fixed in v6:** a sybil rival who played first previewed the challenger's paid game; after a void, one side's
  reveal handed the other perfect information; the daily paid slot was spent at open; a dare could be offered after the
  result was known.
- **On v6, fixed in v7:** a solo-opened sack could be accepted and voided for a forfeit prize (M-1); one dare layout made
  dares about 60/40 for the challenger (M-2); a stranger could collect a forfeit from an idle challenger (L-1); the
  recap missed about 37% of ambushes (I-1).
- **Still open (I-2):** one person playing both seats of a dare from two addresses knows both layouts. No contract can
  tell two addresses of one person apart; a dared sack is never paid at open, and dare prizes are capped at 5 per
  address per day.
- **On v7 (final for the event, open):** an accepter who never plays burns the challenger's daily paid slot (E-1, Low:
  one slot, not funds); the first sack to open shows its winner seat to a player still at round 0 (E-2, worth at most
  0.25 points in a 120,000-dare simulation); a tie shows equal hauls (E-3); an elf's bell can drop Krampus on your
  jackpot (E-8). The reviewer's front-running, proof-replay, double-payout, overflow and reentrancy attempts all failed.

Details, severities and the test for each fix: [docs/SECURITY.md](docs/SECURITY.md).
