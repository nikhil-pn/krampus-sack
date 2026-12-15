<div align="center">

<img src="web/src/app/icon.svg" width="72" alt="Krampus Sack logo: a gift sack" />

# Krampus Sack

**Every on-chain mystery box is already open. This sack isn't.**

A push-your-luck holiday gift game in which the sack, the elves' choices and every haul stay encrypted on-chain.<br />
Your four gifts always hide one sure Krampus and one jackpot, and nobody can see which is which.<br />
Play the three FHE elves alone, or dare a friend: you each hide Krampus and the jackpot in the other's sack, sealed.<br />
Only the winner is ever revealed. Prizes are confidential cUSDT (ERC-7984). Built on the Zama Protocol (FHEVM).

**[Play it (no wallet needed)](https://krampus.exprmnts.fun)** <!-- TODO(main): add " · **[Watch the video](<link>)**" here --> · [For judges](JUDGE.md) · [On-chain proof](docs/PROOF.md) · [Security and 44 attack tests](docs/SECURITY.md) · [Verify it yourself](docs/VERIFY.md) · [How AI built it](AI_USAGE.md)

[![CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml/badge.svg)](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml)
[![Sepolia](https://img.shields.io/badge/Sepolia-v7_live-6b4fa0)](https://sepolia.etherscan.io/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F)
[![Sourcify](https://img.shields.io/badge/source-verified_on_Sourcify-2ea44f)](https://repo.sourcify.dev/11155111/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F)
[![Tests](https://img.shields.io/badge/tests-60_passing-2ea44f)](contracts/test/)
[![Attacks](https://img.shields.io/badge/attack_tests-44_·_refused_or_documented-2ea44f)](docs/SECURITY.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

> [!IMPORTANT]
> **In one minute** ([JUDGE.md](JUDGE.md) has each judging criterion with its evidence):
> - **Live on Sepolia, contract v7** [`0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F`](https://sepolia.etherscan.io/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F), source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F) and [Blockscout](https://eth-sepolia.blockscout.com/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F?tab=contract). Site: https://krampus.exprmnts.fun (a burner wallet and test gas are set up for you, no popups).
> - **Symmetric sealed dares.** You seal where Krampus and the jackpot hide in your friend's sack; they seal where they hide in yours when they accept. You both play the same 12 elf gifts against the same three elves, each against the layout the other chose. The chain compares the two hidden hauls under FHE and publishes one thing, who won (or that it was a tie, which tells each of you the hauls were equal), with a KMS proof checked on-chain.
> - **Hidden hiding places in every sack.** The house picks the places of your sure Krampus and your jackpot inside FHE and rewrites all four of your gifts with `FHE.select`, so storage never shows which is which. Your bell and the moment you stay are real decisions.
> - **One transaction per round** resolves you and all three elves inside FHE. The elves read the encrypted hauls, aim Krampus at whoever leads, and keep reaching while they are behind. If you are quietly ahead, you are the target and can't see it.
> - **Attacked four times.** 60 tests in CI, 44 of them attack tests (40 show the attack refused or detected; 4 document a known limit, 2 of them alongside a refusal). Blind AI reviews of v5 and v6 confirmed nine findings in all; v6 and v7 fix eight of them, each with a test ([`Fixes.ts`](contracts/test/Fixes.ts), [`Dare.ts`](contracts/test/Dare.ts)). The one still open (one person playing both seats of a dare) is documented with its limit, as are one Low and three Info items from a blind review of the final v7, whose front-running, proof-replay and double-payout attempts failed ([SECURITY.md](docs/SECURITY.md)).
> - **Every game is recorded and replayable.** [PROOF.md](docs/PROOF.md) is generated from the contract's events, with every transaction linked; the current counts are in [Live on Sepolia](#live-on-sepolia). Any revealed game replays with **no wallet and no key**, hiding places included: `GAME=<id> npx hardhat run scripts/verify.ts --network sepolia`. The verify page also tells the story of the night.
> - **A dare is usually waiting.** A lobby keeper (a script, not a person) keeps up to three dares open, so a judge alone can usually accept one and play a real head-to-head.
<!-- TODO(main): add "> **Demo video:** <link> · **X post:** <link>" as the last line of this box -->

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.** It is a hackathon entry on testnet only; prizes are test tokens with no value.

<p align="center">
<img src="docs/images/dare-challenger-v7.jpg" width="49%" alt="Live v7 dare, challenger sack #18: every elf gift stays sealed, the verdict says the rival won, and a recap only this player can decrypt says where the rival hid Krampus and the jackpot" />
<img src="docs/images/dare-rival-v7.jpg" width="49%" alt="The same dare from the rival, sack #23: You won the dare (+30 cUSDT), paid confidentially; neither haul was revealed, and the recap shows where the challenger hid Krampus and the jackpot" />
</p>

<p align="center">
<a href="#krampus-sack-in-30-seconds">In 30 seconds</a> ·
<a href="#try-it">Try it</a> ·
<a href="#how-it-works">How it works</a> ·
<a href="#why-it-has-to-be-encrypted">Why encrypted</a> ·
<a href="#fairness-and-how-to-check-it">Fairness</a> ·
<a href="#live-on-sepolia">Live on Sepolia</a> ·
<a href="#security-we-attacked-it">Security</a> ·
<a href="#how-it-fits-the-judging-criteria">Judging criteria</a> ·
<a href="#run-it">Run it</a> ·
<a href="#repository">Repository</a> ·
<a href="#limits">Limits</a>
</p>

## Krampus Sack in 30 seconds

- **A sack nobody can peek into.** 16 wrapped gifts, each an on-chain `FHE.randEuint8(16)` draw against published odds. Krampus is in there, and every round there is more of him (2/16 → 5/16).
- **Your four gifts hide a sure Krampus and a jackpot.** You draw one gift a round. One of your four is Krampus, another is the jackpot (+15), and the other two are ordinary draws. (An elf's bell can still drop a Krampus on top of the jackpot.) Nobody, you included, can see which is which. Reach in every round and you will meet him.
- **Four rounds, two hidden choices a round.** Reach, or stay by the fire (bank your haul, +1 a round). And a bell plan: pull Krampus while you hold your one bell and he is slipped into the path of the elf you name. Nobody can tell whether a bell rang, or where he went.
- **Three elves that decide inside FHE.** Each has a hidden stop threshold, keeps reaching while it is behind, and they gang up on the leader, computed on encrypted hauls.
- **Only the winner is revealed.** An encrypted argmax picks the biggest haul; only the winning seat is made public and crowned with a KMS proof. Your haul is paid as confidential cUSDT, tripled if you win. Then only you can decrypt a recap: where Krampus and the jackpot were, your place, and when an elf ambushed you.
- **Dare a friend.** You each hide Krampus and the jackpot in the other's sack, sealed. You play the same sack against the same elves, each against the layout the other chose, at the same time. The chain compares the two hidden hauls and publishes one thing: who won (+30 cUSDT), or that it was a tie, settled by an encrypted coin.
- **Prove it was fair.** After a game, publish its full history and replay it in the browser or a terminal. Every draw, every elf move, every haul and both hiding places must match the chain, and the verify page tells the story of the night.

## Try it

### 1. Solo: you against three FHE elves (about 3 minutes)

1. Open https://krampus.exprmnts.fun and wait for "Your 20 moves are sealed and ready." (30–90 s, once). Click **Fill a new sack**.
2. Play 4 rounds: **Reach** or **Stay**, and pick an elf for your bell. The elf whisper tells you which elf leads; where you aim is your call. Each round is one transaction plus a private decrypt that only your key can do.
3. **Open the sack.** The winner is crowned on-chain with a KMS proof, your cUSDT stocking is decrypted for you only, and your private recap says where Krampus and the jackpot were hiding.
4. **Reveal and verify this sack.** The verify page decrypts the whole history, replays it ("Fair: replay matches the chain"), checks the hiding places against the original draws and tells the story of the night: who rang a bell, where Krampus went and what he did there.

### 2. Dare a friend (two browsers, or a phone)

1. Fill a sack. **Before round 1**, pick where Krampus and the jackpot hide in your friend's sack and click **Seal the dare and copy link**. Your two choices are encrypted in the browser (one input proof) and sent with `offerDuel`. The contract refuses a dare after round 1 (`TooLate`), so nobody can offer only the sacks that went well.
2. **Your sack now waits.** The contract refuses your round 1 (`WaitingForRival`) until someone accepts, because your friend is about to choose where your Krampus and jackpot hide. Changed your mind? **Cancel the dare and play alone** (`cancelDuel`) makes it a normal paid solo game.
3. Your friend opens the link (`/?duel=<your game id>`), picks where Krampus and the jackpot hide in **your** sack and clicks **Seal and accept the dare** (`acceptDuel(id, trap, treat, proof)`). At that moment your four gifts are rewritten under FHE from their draws with your friend's layout.
4. You both play at the same time: the same 12 elf gifts, the same other draws and the same three elves, each against the layout the other chose. Neither of you can decrypt the other's haul or layout.
5. When both sacks are open, the contract has already compared the two hauls under FHE. Either browser fetches the KMS proof and settles the dare; the verdict comes first on both result screens and shows on `/duel/<id>`. Each recap says where the **other** player hid your Krampus and jackpot.
6. Both sacks stay sealed (reveal is locked) until the dare is settled. If one side walks away, anyone can void the dare 6 hours after the accept (`voidDuel`). If exactly one sack was opened and the other side had started playing, the side that opened wins by forfeit; if the other side never played a round, the dare is simply called off.

**No friend at hand?** The lobby lists **open dares**. A lobby keeper ([`scripts/keeper.ts`](contracts/scripts/keeper.ts), running on our machine from wallet [`0x4A1F8d7c1D94667A57c78358aA517484f22C48e1`](https://sepolia.etherscan.io/address/0x4A1F8d7c1D94667A57c78358aA517484f22C48e1)) keeps up to three dares open with random sealed layouts. Accept one and you seal where its Krampus and jackpot hide; it then plays its side against your layout with a simple policy: reach until it has found its jackpot and met its Krampus, and aim the bell at the leading elf. It is a script, not a person, and it sees only what any player sees (its own decrypted events, haul and whisper).

### 3. Verify any revealed game from a terminal (no wallet, no key)

```bash
git clone https://github.com/nikhil-pn/krampus-sack && cd krampus-sack/contracts && npm ci
GAME=<id> npx hardhat run scripts/verify.ts --network sepolia
# → slot-by-slot table, the elves' thresholds, hauls (contract vs replay), who chose the hiding places
#   and whether the draws match them, then
#   "verdict: FAIR: every draw, elf move, bell plan and haul matches the published rules"
```

It public-decrypts the history through the Zama relayer with your own RPC (set `SEPOLIA_RPC_URL`). It runs the same rules file the tests use ([`contracts/shared/replay.ts`](contracts/shared/replay.ts)), including `checkLayout` for the hiding places. Revealed games are marked in [PROOF.md](docs/PROOF.md). More ways to check in [docs/VERIFY.md](docs/VERIFY.md).

## How it works

```
fill            newGame()                           16 × FHE.randEuint8(16), 3 elf thresholds FHE.randEuint8(8)+6,   10.3–10.7M
                                                    house hiding places, all 4 guest gifts rewritten with FHE.select
dare (opt-in)   offerDuel(id, trap, treat, proof)   seal where Krampus and the jackpot hide in the rival's sack,     1.17M
                                                    before round 1; your own sack now waits (WaitingForRival)
cancel          cancelDuel(id)                      withdraw an unaccepted dare: the sack plays as a normal solo game
accept          acceptDuel(id, trap, treat, proof)  seal the challenger's layout: their 4 gifts rewritten from       9.61M
                                                    their draws; a new game reusing the 12 elf-gift handles, the
                                                    thresholds and the base draws, with the challenger's sealed layout
round × 4       playRound(id, reach, plan, proof)   guest + 3 elves, leader argmax, elf whisper, ambush bits         8.4–10.1M
open            openSack(id)                        encrypted argmax → winner public-decryptable; confidential        1.5–2.7M
                                                    payout; private recap (hiding places, rank, ambushes)
crown           crown(id, seat, kmsProof)           FHE.checkSignatures, once per game                                0.37M
dare result     (2nd openSack judges it)            FHE.gt / FHE.lt of the two hauls, a tie → FHE.randEbool coin
                settleDuel(id, outcome, kmsProof)   FHE.checkSignatures, 30 cUSDT to the winner (5 prizes a day)      1.61M
                voidDuel(id)                        anyone, 6 h after the accept; a forfeit only if the other side started
reveal (opt-in) revealSack(id)                      full history, thresholds, hauls and hiding places public-decryptable  6.9M
```

Gas figures are Sepolia receipts on v7 (from the CLI logs in [`deployments-public/`](contracts/deployments-public/)).
The largest, `newGame` at up to 10.67M (game #1), is 64% of the EIP-7825 per-transaction cap of 16,777,216. The FHEVM mock reports
2.4–4.2× less, so the mock's gas test is a sanity check only.

**Rules.** Gifts: coal 0, small +2, big +5, jackpot +15. A slot is Krampus when its draw `r < 2 + round`; otherwise
coal up to 5, small 6–10, big 11–14, jackpot 15. Pull Krampus without a bell and he takes your whole haul. Staying is
permanent and earns +1 a round. Ties go to the earlier seat (the guest wins ties).

**Hiding places.** In round `r` you draw slot `4r`. When a fresh sack is filled, the house picks the layout inside FHE
from one 8-bit draw: `pair = rem(randEuint8(), 12)`, `trap = pair / 3`, `treat = (trap + pair % 3 + 1) & 3`. That covers
the 12 ordered (trap, treat) pairs. 256 is not a multiple of 12, so four pairs come up with probability 22/256 (8.6%) and
eight with 21/256 (8.2%), against 8.3% for a uniform pick. Then all four of your slots are rewritten with `FHE.select`:
the trap's gift becomes 0 (Krampus in every round), the treat's becomes 15 (the jackpot), and the other two keep their
ordinary draws. Storage shows four fresh ciphertexts and nothing about which is which. If you reach in all four rounds,
you always meet Krampus at least once. The jackpot is sure too, unless an elf's bell drops Krampus on it first. In a
dare, the layout is the one your rival sealed instead of the house's.

**The elves.** After your draw each round, the contract takes an encrypted argmax of all four hauls. Each elf reaches
while its haul is below its hidden threshold (6–13) **or below the top haul** (new in v7), and aims its bell at the
leader's next slot: `d = (leader + 4 − seat) mod 4`; the leader itself throws Krampus out (plan 4). Ties go to the later
seat, so you are the target only when strictly ahead of every elf. In a 100,000-game clear-text simulation the v7 rule
cut a careful guest's win rate against the elves from about 69% to about 57%. The elves read hauls, not stays: your stay
is encrypted even from their logic, so an elf may waste its bell on someone who has already left the table. That is the
reward for staying.

**Payouts.** Your haul is paid at `openSack` as a confidential ERC-7984 transfer: ×3 if you won, ×1 if you didn't,
selected under FHE from the encrypted winner (two scalar multiplications and one `FHE.select`). The multiplier becomes
public once the winning seat is crowned; the amount stays private because your haul does (revealing the sack publishes
it). Each address has 10 paid sacks a day, and a sack takes its paid slot **when it is filled**, not when it is opened
(`gameFlags(id)` shows it). A duelled sack pays only through the dare prize, on both sides. A sealed sack can't be played
until it is accepted or cancelled, and a cancelled dare is a normal paid solo game.

**Dares.** `offerDuel(id, trap, treat, proof)` stores two encrypted positions for the rival's sack. Both are reduced with
`& 3`, and if they name the same gift the jackpot moves one gift on (`(trap + 1) & 3`). The guest can seal a dare only
before round 1, once; `playRound` then reverts `WaitingForRival` until someone accepts. `acceptDuel(id, trap, treat, proof)`
normalises the rival's two positions the same way, lets the rival read what they sealed, and rewrites the challenger's
four gifts from their base draws with that layout (the challenger is still at round 0, so nothing they saw depends on
it). It then creates the rival's game, which reuses game `id`'s 12 elf-gift handles, elf thresholds and four base guest
draws, placed with the challenger's sealed layout. One rival per sack; a rival's game can't be duelled again; a revealed
or cancelled dare can't be taken. The second `openSack` of the pair computes
`select(gt(a,b), 0, select(lt(a,b), 2, select(randEbool(), 1, 3)))` and makes only that publicly decryptable.
`settleDuel` checks the KMS proof and pays the winner 30 cUSDT, at most 5 times per address per day
(`DUEL_PRIZES_PER_DAY`; later wins still count in `duelWins`). Outcomes 1 and 3 both mean a tie decided by Krampus's
coin, so a tie is visible: each player learns that the other's haul equalled their own, and spectators learn that the
two were equal, but not the number. `voidDuel` (anyone, 6 hours after the accept) closes an unfinished dare: if exactly
one side had opened and the other had started playing, the side that opened wins by forfeit (`DuelForfeited`); if the
other side never played a round, or neither side opened, nobody is paid.

**Private recap.** At `openSack` the contract shares four values with the guest's key only (`recapHandles(id)`):
where Krampus was (trap), where the jackpot was (treat), their rank (1 + elves strictly ahead), and an ambush bitmask
(bit `r` set when an elf's bell put Krampus into the guest's round-`r` gift). Since v7 the ambush bit is set by the
re-plant itself, so the recap and the replay agree exactly. In a dare, trap and treat are the places the other player
chose; each player can always read the layout they sealed (the challenger through `dareHandles(id)`).

## Why it has to be encrypted

The judging question is "would the game break if this were public?". The adversary is **the player** (and anyone
reading the chain). The elves are FHE code; hiding things from *you* is the point.

| If this were public… | …the game breaks | How it stays private |
|---|---|---|
| the sack | you read storage, see where Krampus is, and only reach when it is safe | 16 `euint8` ciphertexts from `FHE.randEuint8`; the contract computes on them blind |
| where your sure Krampus and jackpot hide | you stay by the fire before the Krampus gift and reach for the jackpot gift; the bell and the timing of "stay" stop being decisions | the house layout is drawn inside FHE, and all four of your gifts are rewritten with `FHE.select`, so even the write pattern says nothing; you can read the places only after `openSack` |
| the layout your dare rival sealed for you | you sit out their Krampus and wait for their jackpot, and the dare is solved | two `euint8` inputs with a proof; their author can read them, you only after your own `openSack` |
| the elves' hauls and stop thresholds | you would know exactly when the elves stop, who leads, and when you are the target, so staying becomes arithmetic | hauls are `euint8`; `FHE.lt(haul, threshold)` and `FHE.lt(haul, best)` per elf; the leader is an encrypted argmax; you get only a private "which elf leads" whisper |
| where a re-planted Krampus went | the targeted seat simply stays and dodges him | an **oblivious write**: every candidate slot is rewritten with `FHE.select`, only the chosen one becomes Krampus |
| your rival's haul in a dare | the second player knows exactly what to beat and when it is safe to stop | each haul is readable only by its own player; the comparison happens under FHE and only the outcome is decrypted |
| the elf gifts both dare games share | either player would know every elf gift and threshold in advance | the shared handles stay contract-only; both reveals are locked until the dare is settled or voided |
| your stays and your payout | spectators read your strategy and your winnings | reach/stay is an encrypted input (every seat *looks* like it reached, at identical gas); the payout is an ERC-7984 transfer |

What becomes public: the winning seat of each game, and in a dare the outcome (who won, or a tie decided by the coin).
A losing seat's haul is never decrypted unless its player reveals the sack.

**Who can decrypt what (ACL).**

| Value | Contract | Guest | Public |
|---|---|---|---|
| sack slots, original draws | ✓ | – | only after the guest's `revealSack` |
| the guest's four base draws (before the hiding places were written) | ✓ | – | never as such (the revealed gifts show them outside the hiding places) |
| hiding places of the guest's own sack (trap, treat) | ✓ | ✓ after `openSack` | only after `revealSack` |
| a sealed dare layout | ✓ | its author from the seal on; the player it was sealed for after their own `openSack` | only after that player's `revealSack` |
| the guest's rank and ambushed rounds | ✓ | ✓ after `openSack` | – (derivable from a revealed history) |
| guest haul, bell, stay flag, own slot events | ✓ | ✓ | only after `revealSack` |
| elf hauls, thresholds, elf moves | ✓ | – | only after `revealSack` |
| elf whisper (which elf leads) | ✓ | ✓ | – |
| winning seat | ✓ | – | ✓ after `openSack` |
| dare outcome | ✓ | – | ✓ after both sacks are open |
| the other duellist's haul | ✓ | – | only if that player reveals, after the dare is settled or voided |
| payout amount | token | ✓ | – (the ×3/×1 follows from the public winner; the haul stays private) |

## Fairness, and how to check it

- **Randomness:** gifts and elf temperaments come from on-chain `FHE.randEuint8` with power-of-two bounds (16 and 8), so there is no modulo bias. The house hiding places are the one exception: one 8-bit draw mod 12, so four placements have 22/256 and eight have 21/256, within 0.3 points of uniform. A dare's tie coin is `FHE.randEbool`. The odds are contract constants and are printed on the site.
- **Decided before play:** a dare is sealed before round 1 and a sack's paid slot is taken when it is filled, so nobody can choose which sacks to offer or to open after seeing how they went.
- **A fair dare:** each player faces a layout chosen by the other, over the same elf gifts and elves, so neither seat has the edge by construction. (In v6 only the challenger chose a layout, and a blind review found one layout made a dare about 60/40 for the challenger. v7 fixed that.)
- **Winner and dare outcome:** both are computed under FHE and made publicly decryptable. Anyone can fetch the KMS proof and call `crown` / `settleDuel`, which verify it with `FHE.checkSignatures`, once.
- **Full replay (opt-in):** `revealSack` makes every original draw, event, bell plan, the elves' thresholds, the final hauls and the hiding places publicly decryptable. The replay ([`shared/replay.ts`](contracts/shared/replay.ts), used by the tests, the verify page and the CLI verifier) re-derives every elf reach/stay from its threshold and the top haul, checks every elf bell plan against the aim-at-the-leader rule, checks every event and all four hauls, and requires the replayed winner to equal the crowned one. `checkLayout` checks that the trap's gift was drawn as 0 and the treat's as 15.
- **No house peeking:** the elves are not an off-chain bot. Their moves, and the house hiding places, are computed inside FHE, so even the deployer cannot see them. There is no owner, admin, pause or withdraw function.

## Live on Sepolia

| | |
|---|---|
| KrampusSack v7 | [`0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F`](https://sepolia.etherscan.io/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F), deployed in [`0x3925d3a4…`](https://sepolia.etherscan.io/tx/0x3925d3a4d11e76dc7793405b0518fe353f19a4eadbe67fde67531d55f30755a9) (block 12340966) |
| Source | verified on [Sourcify](https://repo.sourcify.dev/11155111/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F) (a "match": with `bytecodeHash: "none"` an exact match is not possible) and [Blockscout](https://eth-sepolia.blockscout.com/address/0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F?tab=contract); not on Etherscan |
| Prize token | cUSDTMock (ERC-7984) [`0x4E7B06D78965594eB5EF5414c357ca21E1554491`](https://sepolia.etherscan.io/address/0x4E7B06D78965594eB5EF5414c357ca21E1554491); treasury funded with 1,000,000 test cUSDT in [`0x3b4b03cc…`](https://sepolia.etherscan.io/tx/0x3b4b03cc77eb4b605cca2f6bd0202d42b50ea2b3ea484c50bb0378bb41933c34) |
| Site | https://krampus.exprmnts.fun (mirror: https://krampus-sack.vercel.app) |
| Games and dares | <!-- counts:start -->26 games from 17 addresses, 12 crowned (guest 4, elves 8), 7 revealed for public replay, 5 dares accepted (4 settled), 3 more open and waiting for a rival, 122 transactions as of block 12342332.<!-- counts:end --> Every transaction in [docs/PROOF.md](docs/PROOF.md), generated from the contract's events; live counters on the site's [Hall of crowns](https://krampus.exprmnts.fun/#hall) |
| Lobby keeper | [`0x4A1F8d7c1D94667A57c78358aA517484f22C48e1`](https://sepolia.etherscan.io/address/0x4A1F8d7c1D94667A57c78358aA517484f22C48e1) keeps up to three dares open ([`scripts/keeper.ts`](contracts/scripts/keeper.ts)); its games are marked in PROOF.md |
| Record | [`contracts/deployments-public/sepolia.json`](contracts/deployments-public/sepolia.json); CLI logs of full games next to it |

**Versions.** Every version was deployed on Sepolia during the event; v1–v6 are retired and kept with their games in
[`contracts/deployments-public/`](contracts/deployments-public/).

| Version | Contract | What it added |
|---|---|---|
| **v7 (live)** | `0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F` | symmetric sealed dares (the challenger waits for the rival's seal, or cancels); no forfeit when the other side never played; a 6-hour window; 5 dare prizes a day per address; elves keep reaching while behind; exact ambush bits. Fixes the v6 review's M-1, M-2, L-1 and I-1 |
| v6 | [`0xA991EB979262100FE12F1D9f29A101c78212eA7b`](https://sepolia.etherscan.io/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b) | hiding places, one-sided sealed dares, the private recap, the story of the night; fixes for the four exploits the v5 review confirmed |
| v5 | [`0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052) | duels on the same sealed sack, opt-in dares, the attack suite's fixes, the no-key CLI verifier, CI |
| v4 | [`0xd3cE04d0b3C0A301430A131E715bfa50c616D50c`](https://sepolia.etherscan.io/address/0xd3cE04d0b3C0A301430A131E715bfa50c616D50c) | input proof required for every move; the paid cap counted by fill day |
| v1–v3 | [v1](https://sepolia.etherscan.io/address/0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6) · [v2](https://sepolia.etherscan.io/address/0xB4b758bB8E3Fd7fA055fDbb8fcC218E092F07ADa) · [v3](https://sepolia.etherscan.io/address/0x3204575456Ec1bd0d6f8183632E9746B0B80F835) | the game, the verify page, the burner and drip; the winner's payout tripled under FHE; elves aim at the encrypted leader |

**Dare #3 on v7, played from the CLI with [`scripts/duel.ts`](contracts/scripts/duel.ts)** ([full log](contracts/deployments-public/sepolia-v7-duel-3.txt)).
The challenger sealed Krampus into the rival's gift 3 and the jackpot into gift 4, and their own sack waited: a round
sent before the accept was refused. The rival accepted and sealed Krampus into the challenger's gift 2 and the jackpot
into gift 1. The challenger found that jackpot (15), rang the bell on the Krampus in gift 2, reached again and lost the
haul to a Krampus an elf's bell had dropped into gift 3, then stayed with 1. The rival drew a big gift and a jackpot,
then stayed by the fire for the last two rounds. They never opened the sealed Krampus in gift 3, and their recap shows
that the elves, chasing the leader, had also slipped Krampus into their gifts for rounds 3 and 4. The rival won, 22 to 1. Only "rival won" was made public, until both players chose to reveal their sacks.

| step | who | tx | gas | what only that player saw |
|---|---|---|---|---|
| newGame #3 | challenger | [`0xc1002c3c…`](https://sepolia.etherscan.io/tx/0xc1002c3cea2bd0828111fa75cc7c31a837c0622ad1dc66cf703bcd438bdcfac6) | 10.58M | 16 sealed draws |
| offerDuel #3 | challenger | [`0xd246879c…`](https://sepolia.etherscan.io/tx/0xd246879cd3e04e1d7b021a2864fc806f1f0754657bc7825b1e67c418d4ad08e6) | 1.17M | sealed: Krampus in the rival's gift 3, jackpot in gift 4 |
| acceptDuel → #7 | rival | [`0x4c84b30e…`](https://sepolia.etherscan.io/tx/0x4c84b30e3a5eb8e4a9d8c7abe2f84c12d975c40ea98f8f17a1727fe5bbc78781) | 9.61M | sealed back: Krampus in the challenger's gift 2, jackpot in gift 1; the 12 elf-gift handles are identical |
| round 1 | challenger · rival | [`0x80bf8895…`](https://sepolia.etherscan.io/tx/0x80bf8895b27b1e12c364b7ed71323f7cac1823495b51b7fede80005fe27ea7aa) · [`0xd884885c…`](https://sepolia.etherscan.io/tx/0xd884885cd06de7035449ce6030a4ef123020e4412985a2c9b29bf5b63dc87076) | 10.06M · 10.06M | jackpot, haul 15 · big gift, haul 5 |
| round 2 | challenger · rival | [`0xee68f2ea…`](https://sepolia.etherscan.io/tx/0xee68f2ea26c16182ea76747b7574c16e49d0b2f7225a7580f0d909908b4deb86) · [`0x5ef3d120…`](https://sepolia.etherscan.io/tx/0x5ef3d1207432be42a86e14f146082ab4688cd69babf668d97e84238fc469e48b) | 9.99M · 9.98M | Krampus, bell rang · jackpot, haul 20 |
| round 3 | challenger · rival | [`0xf34efe18…`](https://sepolia.etherscan.io/tx/0xf34efe18d476c975f75a4db5fd291a932734a8313788f79a058eaadc08fc8af3) · [`0x77505430…`](https://sepolia.etherscan.io/tx/0x775054305b08d5419fac3813fede0b9b1935867778eaa90bd170b546b248e1a6) | 9.99M · 9.98M | Krampus took the sack · stayed, haul 21 |
| round 4 | challenger · rival | [`0x068010a7…`](https://sepolia.etherscan.io/tx/0x068010a7a8261f97d8e1dcea9267add733c9d53c37284b41b37d6b8f9c1bd7d0) · [`0xdce6daaa…`](https://sepolia.etherscan.io/tx/0xdce6daaa7532410602efd4791d1a6b1055a7f6dde800dfa75ad54149a88fb559) | 8.38M · 8.38M | stayed, haul 1 · stayed, haul 22 |
| openSack #3 | challenger | [`0xf36bb136…`](https://sepolia.etherscan.io/tx/0xf36bb1361582916676ce128c5350a4bcdb06b04c8ff691a1ba4bc2c9948544e3) | 1.51M | recap: Krampus in gift 2, jackpot in gift 1 (the rival's places); 4th of 4; ambushed in round 3 |
| openSack #7 (judges the dare) | rival | [`0xda15fe75…`](https://sepolia.etherscan.io/tx/0xda15fe7516cb3fec1f61009d2516ac8d8ac4304b1b3c7d657bb045e36b12b35d) | 2.02M | recap: Krampus in gift 3, jackpot in gift 4 (the challenger's places); 1st of 4 |
| settleDuel | anyone | [`0x6ddbed44…`](https://sepolia.etherscan.io/tx/0x6ddbed44760ae727f2db5ff1b2e561b6e28e6f0b5ef870c1624e57168063605a) | 1.61M | public: **rival won**, +30 cUSDT; the hauls stay private |
| revealSack #3 / #7 | each player | [`0xbb31b3fd…`](https://sepolia.etherscan.io/tx/0xbb31b3fd1bb8473c51876c497361a4f18e732efb62626a1ce48fa3d2f94d8023) · [`0x6be367b3…`](https://sepolia.etherscan.io/tx/0x6be367b33ba2d304d05e38e86a46b4c7893b697bc033105f0030ad193fb1451f) | | opt-in; both replays match the chain ([/verify/3](https://krampus.exprmnts.fun/verify/3), [/verify/7](https://krampus.exprmnts.fun/verify/7)) |

Measured on Sepolia (Dec 2026): one FHE transaction 8–70 s depending on load, a user decrypt 3–6 s, a public decrypt ~3 s;
the one-off 20-value input encryption 30–90 s (66–93 s measured on 15 Dec), done in the background before play.

## Security: we attacked it

Full report in [docs/SECURITY.md](docs/SECURITY.md). Every attack below is a test that runs in CI.

| Category | What is tried | Tests |
|---|---|---|
| ACL / privacy | read the sack, the elves, another player's haul, your own hiding places before `openSack`, the layout your dare rival sealed, raw storage | 9 |
| Input-proof injection | contract-owned handles as a move with an empty proof, type confusion, a move as the public `true` handle, out-of-range dare values | 4 |
| Out-of-order calls | ghost game, crown before open, open twice, play after open, seat 4, a stranger's reveal | 2 |
| KMS proof binding | crown game B with game A's proof; settle a dare with a forged outcome | 2 |
| Overflow | wrap a haul or a payout | 1 |
| Gas side channel | tell reach from stay, or one bell plan from another, by gas | 1 |
| Gas cap | a transaction over the EIP-7825 per-transaction cap | 2 |
| Replay forgery | a forged history the verify page would accept | 6 |
| Economic exploits | every exploit the reviewers confirmed, re-run as a test; the daily caps; an under-funded treasury | 12 |
| Dare guards | accept your own sack, a second rival, duel a revealed sack, play a sealed sack before the accept, reveal before settling, void too early | 5 |
| **All attack and guard tests** | (the other 16 of the 60 tests check the game rules) | **44** |

**Fixed after independent reviews.** Blind AI review agents attacked v5 and v6 with exploit tests and a clear-text
simulation. Every finding but one was fixed in the next version, with a test (the exploits re-run in
[`Fixes.ts`](contracts/test/Fixes.ts); the symmetric dare and the ambush bits in [`Dare.ts`](contracts/test/Dare.ts)):

| Found on | Finding | Fixed in |
|---|---|---|
| v5 | a sybil rival who played first previewed the challenger's **paid** game (H-1 a) | v6: a duelled sack pays only through the dare prize |
| v5 | after a void, one side's reveal handed the other perfect information (H-1 b) | v6: that game is `tainted`; its crown doesn't count and it is unpaid |
| v5 | the daily paid slot was spent at open, so a player could open only the best hauls | v6: the slot is taken at fill |
| v5 | a dare could be offered after the result was known; a losing rival could never open | v6: sealed before round 1; a void pays the side that opened |
| v6 | a sack opened solo was paid, then a second address accepted it and the void paid +30 by forfeit (M-1) | v7: a sealed dare waits for its rival; 5 dare prizes a day per address |
| v6 | one dare layout dominated: dares were about 60/40 for the challenger (M-2) | v7: symmetric dares, each side seals the other's layout |
| v6 | a stranger could accept an idle challenger's dare and collect a forfeit (L-1) | v7: no forfeit when the other side never played |
| v6 | the recap missed about 37% of ambushes (I-1) | v7: the re-plant sets the ambush bit itself |

Still open: **I-2**, one person playing both seats of a dare from two addresses knows both layouts. No contract can tell
two addresses of one person apart; a dared sack is never paid at open, and dare prizes are capped at 5 per address per
day. Other accepted testnet limits: the paid cap is per address, so fresh burners get around it; an under-funded
treasury would pay an encrypted 0; the faucet is rate-limited per address, per IP and by a shared on-chain budget, but a
determined bot can still spend it. Details and the reasoning in [docs/SECURITY.md](docs/SECURITY.md).

## How it fits the judging criteria

Each criterion with its evidence is in [JUDGE.md](JUDGE.md).

| Criterion | In one line |
|---|---|
| Gameplay & UX | Push-your-luck where your four gifts always hide a sure Krampus and a jackpot, so the bell and the moment you stay are real decisions; elves that hunt the leader and chase when behind; **symmetric sealed dares** where a real person hides your Krampus while you hide theirs; a private recap and a story of the night; one transaction per round, no wallet popups. |
| Confidentiality design | The game breaks if any of it is public (table above): sealed sack, hidden hiding places written obliviously, sealed dare layouts, encrypted elf decisions, oblivious re-plant, winner-only reveal, dare hauls compared under FHE with only the outcome decrypted. |
| Fairness | On-chain `FHE.randEuint8`, published odds (and the one small mod-12 bias stated), dares and paid slots fixed before play, a dare where each side faces the other's layout, KMS-verified crown and dare outcome, opt-in full replay in the browser and from a terminal with no key. |
| Functionality | Live on Sepolia v7; solo games and dares played from the CLI and the browser, and a lobby keeper so a visitor alone can play a dare; every transaction in [PROOF.md](docs/PROOF.md). |
| Demo | A real-person video: sealing a dare both ways, a live round with the bell, the verdict on two screens, the private recap and the story of the night ([script](docs/VIDEO-SCRIPT.md)). |
| Code quality | One contract with no owner or admin; 60 tests in CI (game rules, payouts, ACL, randomized replays, dares, hiding places, 44 attack tests including every reviewer exploit re-run); one shared rules file for tests, verify page and CLI; source verified on Sourcify and Blockscout. |

## How it is built

**One transaction per round.** `playRound` resolves the guest and all three elves: reach/stay, the Krampus check, the
bell, the gift tier and value, the haul update and the oblivious re-plant into up to 3 slots ahead (with the ambush
bits), plus the encrypted leader between the guest and the elves and the elf whisper after them. That is about 150 FHE
operations, under the per-transaction HCU limits (20M total, 5M depth), and under the 16.78M per-transaction gas cap on
Sepolia (the attack suite checks every function). The contract compiles to 19,239 bytes of runtime code, under the
24,576-byte limit.

**The move bundle: encrypt once, play four rounds.** Encrypting an input takes 8–25 s, too slow for every click. Before
the game, the browser encrypts all 20 possible moves (each round: reach, stay, bell plans 1–3) in one proof, shuffled
with `crypto.getRandomValues` so a handle's position says nothing about its value. Each round then costs one
transaction plus a ~5 s private decrypt. A dare's two hiding places are encrypted separately, with one proof.

**No wallet popups.** A burner key lives in the browser; `/api/drip` tops it up with test gas (sized to the current gas
price, rate-limited per address, per IP and by a shared on-chain budget). The SDK's EIP-712 decrypt permit is signed
silently by the burner.

**"Your eyes only" vs "what the chain sees".** The side panel shows your values next to the ciphertext handles the chain
holds, and every transaction is listed with a one-line note on what was and wasn't revealed.

## Run it

```bash
# 1. tests (FHEVM mock, no network): 60 passing
cd contracts && npm ci && npx hardhat test

# 2. deploy your own on Sepolia and fund its treasury
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/deploy.ts --network sepolia

# 3. play full solo games and a full dare from the CLI (timed proof logs in deployments-public/)
DEPLOYER_PRIVATE_KEY=0x… GAMES=3 npx hardhat run scripts/smoke.ts --network sepolia
DEPLOYER_PRIVATE_KEY=0x… RIVAL_PRIVATE_KEY=0x… DARE=2,4 BACK=1,3 npx hardhat run scripts/duel.ts --network sepolia

# 4. keep open dares in the lobby (plays its side when someone accepts)
KEEPER_PRIVATE_KEY=0x… npx hardhat run scripts/keeper.ts --network sepolia

# 5. verify any revealed game, and rebuild docs/PROOF.md from the chain (no key)
GAME=<id> npx hardhat run scripts/verify.ts --network sepolia
npx hardhat run scripts/proof.ts --network sepolia

# 6. the web app
cd ../web && npm ci
DRIP_PRIVATE_KEY=0x… NEXT_PUBLIC_SACK_ADDRESS=0x… NEXT_PUBLIC_SACK_DEPLOY_BLOCK=… npm run dev   # http://localhost:3460
```

`DARE` is where the challenger hides Krampus and the jackpot in the rival's sack, `BACK` where the rival hides them in the
challenger's (gift numbers 1–4). CI runs the contract tests and the web build on every push to `main` and on every pull
request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Repository

```text
contracts/
  contracts/KrampusSack.sol      the game: sack, hiding places, elves, payouts, dares, recap (one contract, no owner)
  contracts/mocks/…              ERC-7984 test token (local tests only)
  shared/replay.ts               clear-text rules replay + checkLayout: tests, verify page, CLI verifier
  test/KrampusSack.ts            game rules, payouts, ACL, randomized replays (16)
  test/Dare.ts                   hiding places, sealed dares both ways, the private recap (9)
  test/Duel.ts                   dares: same elves, encrypted head-to-head, tie coin, void, guards (12)
  test/Fixes.ts                  the exploits the independent reviews confirmed (J1–J4 on v5, M-1, L-1 on v6), re-run (8)
  test/Attack.ts                 attack suite (15)
  scripts/deploy.ts              deploy + fund the cUSDT treasury
  scripts/smoke.ts               full solo games on Sepolia with timed proof logs (OFFER=1 leaves open dares)
  scripts/duel.ts                a full dare on Sepolia between two wallets (DARE=trap,treat BACK=trap,treat)
  scripts/keeper.ts              the lobby keeper: keeps up to 3 dares open and plays its side when one is accepted
  scripts/verify.ts              verify any revealed game, hiding places included, no wallet or key
  scripts/proof.ts               rebuild docs/PROOF.md from the contract's events, no key
  deployments-public/            every deployment and every logged game (v1–v7)
web/                             Next.js 16 + @zama-fhe/sdk 3.9.2 + viem
  src/lib/game.ts                the move bundle, transactions, decrypts, dares, the recap
  src/components/Game.tsx        the table, rounds, the dare picker, invites, results and the recap
  src/components/Verify.tsx      browser replay of a revealed game and the story of the night
  src/components/Duel.tsx        the public dare page
  src/components/OpenDares.tsx   the lobby's open dares
  src/components/Hall.tsx        live counters from contract events and tallies
  src/app/api/drip               gas faucet for burners
  src/app/api/relayer            relayer proxy (from the official SDK example)
docs/                            PROOF, VERIFY, SECURITY, video script, X thread, forum post, form answers
JUDGE.md                         the six criteria with evidence
AGENTS.md                        how to work in this repo (for people and coding agents)
AI_USAGE.md                      how AI built Krampus Sack, and how each part was checked
```

## Limits

- The elves are on-chain FHE bots, not people; the human-vs-human mode is the dare (same elves, played at the same time
  after the accept). The lobby keeper is a script with a simple policy, not a person.
- A sealed dare waits for a rival: the challenger can't play until someone accepts, or until they cancel the dare.
- `revealSack` is opt-in and also publishes that game's bell plans, final haul and hiding places, which makes the payout
  derivable. If it is never called, only the winning seat is public.
- One person playing both seats of a dare from two addresses knows both layouts (I-2). That can't be prevented by a
  contract; dare prizes are capped at 5 per address per day, and a dared sack is never paid at open.
- One duellist's reveal publishes the elf gifts and thresholds both games share. Together with the other player's public
  crowned seat and the dare outcome, an observer can narrow down the other player's moves. The other player's own
  hiding places stay sealed unless they reveal too.
- A tie is public: outcomes 1 and 3 say the hauls were equal before the coin picked a winner.
- Paid games are capped per address, and burners are free, so the cap is a speed bump on testnet, not sybil resistance.
  A mainnet version would use stakes (below).
- The burner key sits in `localStorage` (the site sends `X-Frame-Options: DENY`); treat it as a testnet toy wallet.

## Roadmap to mainnet

- **Staked dares:** both players escrow cUSDT with `confidentialTransferFrom`; the winner takes the pot. Collusion and
  sybils then net zero, and the house prize goes away.
- **Seasons:** a weekly sealed sack everyone can duel, with an encrypted running best (`FHE.max`) and only the champion
  revealed.
- **Real treasury accounting:** a public liability counter against the funded amount, so an empty treasury is reported
  without leaking any payout.

## Hackathon notes

Built for the Zama Developer Program Mainnet Season 5, "Confidential Gaming", 11–15 Dec 2026.
- v1 (11 Dec): the game, verify page, burner + drip, move bundle.
- v2–v3 (15 Dec): the winner's payout tripled under FHE; elves aim Krampus at the encrypted leader; reveal publishes thresholds and hauls; Sourcify verification; faucet fix.
- v4–v5 (15 Dec): duels on the same sealed sack; the attack suite and its fixes (input proof required, cap by fill day, rival paid only through the duel); the no-key CLI verifier; CI; Hall of crowns.
- v6 (15 Dec): hiding places (a sure Krampus and a jackpot among the guest's gifts, written obliviously); sealed dares; the private recap; the story of the night; fixes for the four weaknesses an independent review confirmed on v5.
- v7 (15 Dec): symmetric sealed dares; elves that chase when behind; exact ambush bits; the dare prize cap; the lobby keeper; fixes for the v6 review's M-1, M-2, L-1 and I-1.

## Team

- **Nikhil P N** ([@nikhil-pn](https://github.com/nikhil-pn)): contracts, frontend, testing, deployment.
- **Hina Hanan** ([@Hina-Hanan](https://github.com/Hina-Hanan)): ideas and product direction, game and visual design, the demo video.

## AI usage

Krampus Sack was built by Nikhil P N and Hina Hanan working with an AI coding agent (Claude Code). What the agent wrote, what the human
decided, how each part was checked and where the agent was wrong are in [AI_USAGE.md](AI_USAGE.md).

## License

MIT
