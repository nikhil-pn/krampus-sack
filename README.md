<div align="center">

<img src="web/src/app/icon.svg" width="72" alt="Krampus Sack logo: a gift sack" />

# Krampus Sack

**Every on-chain mystery box is already open. This sack isn't.**

A push-your-luck holiday gift game in which the sack, the elves' choices and every haul stay encrypted on-chain.<br />
Your four gifts always hide one sure Krampus and one sure jackpot, and nobody can see which is which.<br />
Play the three FHE elves alone, or dare a friend: you seal where their Krampus and jackpot hide in their copy of your sack.<br />
Only the winner is ever revealed. Prizes are confidential cUSDT (ERC-7984).

**[Play it (no wallet needed)](https://krampus-sack.vercel.app)** · [Verify a game](https://krampus-sack.vercel.app/verify/1) · [A settled dare](https://krampus-sack.vercel.app/duel/1) · [For judges](JUDGE.md) · [On-chain proof](docs/PROOF.md) · [Verify it yourself](docs/VERIFY.md) · [Security](docs/SECURITY.md)

[![CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml/badge.svg)](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml)
[![Sepolia](https://img.shields.io/badge/Sepolia-v6_live-6b4fa0)](https://sepolia.etherscan.io/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b)
[![Sourcify](https://img.shields.io/badge/source-verified_on_Sourcify-2ea44f)](https://repo.sourcify.dev/11155111/0xA991EB979262100FE12F1D9f29A101c78212eA7b)
[![Tests](https://img.shields.io/badge/tests-56_passing-2ea44f)](contracts/test/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

> [!IMPORTANT]
> **For judges: one minute.** The six criteria, one line each with evidence: [JUDGE.md](JUDGE.md).
>
> - **Live on Sepolia:** contract v6 [`0xA991EB979262100FE12F1D9f29A101c78212eA7b`](https://sepolia.etherscan.io/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b), source verified on [Sourcify](https://repo.sourcify.dev/11155111/0xA991EB979262100FE12F1D9f29A101c78212eA7b) and [Blockscout](https://eth-sepolia.blockscout.com/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b?tab=contract). Site: https://krampus-sack.vercel.app (a burner wallet and test gas are set up for you).
> - **Hidden hiding places.** Every sack puts one sure Krampus and one sure jackpot among your four gifts. The house picks the places inside FHE and rewrites all four gifts with `FHE.select`, so storage never shows which is which. Reach in all four rounds and you will meet Krampus; your bell and when you stay decide what he costs you.
> - **One transaction per round** resolves you and all three elves inside FHE. The elves read the encrypted hauls and aim Krampus at whoever leads, which can be you, and you can't see it coming.
> - **Sealed dares.** You choose, encrypted, which of a friend's four gifts is Krampus and which is the jackpot. They play your sack against the same elves and learn your choice only when their own sack is open. The two hauls are compared with `FHE.gt`/`FHE.lt` and only the outcome is published, with a KMS proof checked on-chain. Equal hauls go to Krampus's encrypted coin (`FHE.randEbool`). The outcome then says "tie", so each player learns that the other's haul equalled their own.
> - **A private recap** at `openSack`: only you can decrypt where Krampus and the jackpot were, your place at the table, and most rounds in which an elf's bell ambushed you (see I-1 in SECURITY.md). The chain still shows only the winning seat.
> - **Every game is recorded:** 12 games and 2 settled dares (one played from a browser) as of block 12340005 on this contract so far, each transaction linked in [PROOF.md](docs/PROOF.md). Any revealed game replays with **no wallet and no key**, hiding places included: `GAME=1 npx hardhat run scripts/verify.ts --network sepolia`. The verify page also tells the story of the night.
> - **Attacked, then fixed:** 56 tests in CI, including a 15-test [attack suite](docs/SECURITY.md). An independent review of v5 confirmed four weaknesses in the duel and the daily cap. v6 fixes all four, and [`Fixes.ts`](contracts/test/Fixes.ts) re-runs each exploit against v6.
> - **We left dares for you:** the lobby lists sacks our team sealed as dares. Accept one and play against a real player's hiding places, no second browser needed.
>
> **Demo video:** link added at submission · **X post:** link added at submission

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.** It is a hackathon entry on testnet only; prizes are test tokens with no value.

<p align="center">
<img src="docs/images/bell-rang.jpg" width="49%" alt="A round reveal only the player can see: Krampus! Your bell rang. The elves' hauls stay hidden" />
<img src="docs/images/recap-v6.jpg" width="49%" alt="After openSack: the crown, a 9 cUSDT confidential payout, and a recap only the player can decrypt: where Krampus and the jackpot were hidden, and the player's place at the table" />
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

- **A sack nobody can peek into.** 16 wrapped gifts, each an on-chain `FHE.randEuint8(16)` draw against published odds. Krampus is in there, and every round there is more of him (2/16 → 5/16).
- **Your four gifts hide a sure Krampus and a sure jackpot.** You draw one gift a round. One of your four is Krampus, another is the jackpot (+15), and the other two are ordinary draws. Nobody, you included, can see which is which. Reach in every round and you will meet him.
- **Four rounds, two hidden choices a round.** Reach, or stay by the fire (bank your haul, +1 a round). And a bell plan: pull Krampus while you hold your one bell and he is slipped into the path of the elf you name. Nobody can tell whether a bell rang, or where he went.
- **Three elves that decide inside FHE.** Each has a hidden stop threshold, and they gang up on the leader, computed on encrypted hauls. If you are quietly ahead, you are the target.
- **Only the winner is revealed.** An encrypted argmax picks the biggest haul; only the winning seat is made public and crowned with a KMS proof. Your haul is paid as confidential cUSDT, tripled if you win. Then only you can decrypt a recap: where Krampus and the jackpot were, your place, and when an elf ambushed you.
- **Dare a friend.** Seal which of their four gifts is Krampus and which is the jackpot. They play your sack with the same elves and elf gifts, and learn your choice only when their sack is open. The chain compares the two hidden hauls and publishes one thing: who won (+30 cUSDT).
- **Prove it was fair.** After a game, publish its full history and replay it in the browser or a terminal. Every draw, every elf move, every haul and both hiding places must match the chain, and the verify page tells the story of the night.

## Try it

### 1. Solo: you against three FHE elves (about 3 minutes)

1. Open https://krampus-sack.vercel.app and wait for "Your 20 moves are sealed and ready." (about 30 s, once). Click **Fill a new sack**.
2. Play 4 rounds: **Reach** or **Stay**, and pick an elf for your bell. The elf whisper tells you which elf leads; where you aim is your call. Each round is one transaction plus a private decrypt that only your key can do.
3. **Open the sack.** The winner is crowned on-chain with a KMS proof, your cUSDT stocking is decrypted for you only, and your private recap says where Krampus and the jackpot were hiding.
4. **Reveal and verify this sack.** The verify page decrypts the whole history, replays it ("Fair: replay matches the chain"), checks the hiding places against the original draws and tells the story of the night: who rang a bell, where Krampus went and what he did there.

### 2. Dare a friend (two browsers)

1. Fill a sack. **Before you play round 1**, pick in the side panel which of your friend's four gifts hides Krampus and which hides the jackpot, then click **Seal the dare and copy link**. Your two choices are encrypted in the browser (one input proof) and sent with `offerDuel`. The link is `/?duel=<your game id>`. Dares are opt-in, and the contract refuses one after round 1 (`TooLate`), so nobody can offer only the sacks that went well.
2. Your friend clicks **Accept the duel** and plays your sack: the same three elves, the same 12 elf gifts and your other draws, with Krampus and the jackpot where you hid them.
3. When both sacks are open, the contract has already compared the two hauls under FHE. Either browser fetches the KMS proof and settles the dare; the verdict comes first on both result screens and shows on `/duel/<id>`.
4. Both sacks stay sealed (reveal is locked) until the dare is settled. If one side walks away, anyone can void the dare one hour after the accept (`voidDuel`). If exactly one sack was opened, that side wins the prize by forfeit.

**No friend at hand?** The lobby lists **open dares**: sacks our team sealed. Accept one and play against a real player's hiding places.

### 3. Verify any revealed game from a terminal (no wallet, no key)

```bash
git clone https://github.com/nikhil-pn/krampus-sack && cd krampus-sack/contracts && npm ci
GAME=1 npx hardhat run scripts/verify.ts --network sepolia
# → slot-by-slot table, the elves' thresholds, hauls (contract vs replay), who chose the hiding places
#   and whether the draws match them, then
#   "verdict: FAIR: every draw, elf move, bell plan and haul matches the published rules"
```

It public-decrypts the history through the Zama relayer with your own RPC (set `SEPOLIA_RPC_URL`). It runs the same rules file the tests use (`contracts/shared/replay.ts`), including `checkLayout` for the hiding places. More ways to check in [docs/VERIFY.md](docs/VERIFY.md).

## How it works

```
fill            newGame()                 16 × FHE.randEuint8(16), 3 elf thresholds FHE.randEuint8(8)+6,    ~10.6M gas
                                          house hiding places, all 4 guest gifts rewritten with FHE.select
dare (opt-in)   offerDuel(id, trap, treat, proof)   2 encrypted hiding places for the rival, before round 1  ~1.2M gas
accept          acceptDuel(id)            reuse the 12 elf-gift handles, thresholds and base draws;          ~7.9M gas
                                          write the rival's 4 gifts with the sealed hiding places
round × 4       playRound(id, reach, plan, proof)   guest + 3 elves, leader argmax, elf whisper             ~9.4M gas
open            openSack(id)              encrypted argmax → winner public-decryptable; confidential payout; ~2.0–2.5M gas
                                          private recap (hiding places, rank, ambushes) for the guest
crown           crown(id, seat, kmsProof)            FHE.checkSignatures, once per game                    ~0.37M gas
dare result     (2nd openSack judges it)  FHE.gt / FHE.lt of the two hauls, a tie → FHE.randEbool coin
                settleDuel(id, outcome, kmsProof)    FHE.checkSignatures, 30 cUSDT to the winner           ~1.5M gas
                voidDuel(id)              anyone, 1 h after the accept; forfeit prize if exactly one side opened
reveal (opt-in) revealSack(id)            full history, thresholds, hauls and hiding places public-decryptable ~5.3–6.9M gas
```

**Rules.** Gifts: coal 0, small +2, big +5, jackpot +15. A slot is Krampus when its draw `r < 2 + round`; otherwise
coal up to 5, small 6–10, big 11–14, jackpot 15. Pull Krampus without a bell and he takes your whole haul. Staying is
permanent and earns +1 a round. Ties go to the earlier seat (the guest wins ties).

**Hiding places.** In round `r` you draw slot `4r`. When a fresh sack is filled, the house picks the layout inside FHE
from one 8-bit draw: `pair = rem(randEuint8(), 12)`, `trap = pair / 3`, `treat = (trap + pair % 3 + 1) & 3`. That covers
the 12 ordered (trap, treat) pairs. 256 is not a multiple of 12, so four pairs come up with probability 22/256 (8.6%) and
eight with 21/256 (8.2%), against 8.3% for a uniform pick. Then all four of your slots are rewritten with `FHE.select`:
the trap's gift becomes 0 (Krampus in every round), the treat's becomes 15 (the jackpot), and the other two keep their
ordinary draws. Storage shows four fresh ciphertexts and nothing about which is which. If you reach in all four rounds,
you always meet Krampus at least once. The jackpot is sure too, unless an elf's bell drops Krampus on it first.

**The elves.** After your draw each round, the contract takes an encrypted argmax of all four hauls. Each elf reaches
while its haul is below its hidden threshold (6–13) and aims its bell at the leader's next slot: `d = (leader + 4 − seat) mod 4`,
and the leader itself throws Krampus out (plan 4). Ties go to the later seat, so you are the target only when strictly
ahead of every elf. The elves read hauls, not stays: your stay is encrypted even from their logic, so an elf may waste
its bell on someone who has already left the table. That is the reward for staying.

**Payouts.** Your haul is paid at `openSack` as a confidential ERC-7984 transfer: ×3 if you won, ×1 if you didn't,
selected under FHE from the encrypted winner (two scalar multiplications and one `FHE.select`). The amount stays private
because your haul does (revealing the sack publishes it). Each address has 10 paid sacks a day, and a sack takes its paid
slot **when it is filled**, not when it is opened (`gameFlags(id)` shows it). A duelled sack pays only through the dare
prize, on both sides; a challenger who opens before anyone accepts is paid as usual.

**Dares.** `offerDuel(id, trap, treat, proof)` stores two encrypted positions. Both are reduced with `& 3`, and if they
name the same gift the jackpot moves one gift on (`(trap + 1) & 3`). The guest can seal a dare only before round 1, once.
`acceptDuel(id)` creates a game that reuses game `id`'s 12 elf-gift handles and elf thresholds, plus its four base guest
draws, placed with the sealed layout. One rival per sack; a rival's game can't be duelled again; a revealed sack can't be
duelled. The second `openSack` of the pair computes
`select(gt(a,b), 0, select(lt(a,b), 2, select(randEbool(), 1, 3)))` and makes only that publicly decryptable.
`settleDuel` checks the KMS proof and pays the winner 30 cUSDT. Outcomes 1 and 3 both mean a tie decided by Krampus's
coin, so a tie is visible: each player learns that the other's haul equalled their own, and spectators learn that the
two were equal, but not the number. `voidDuel` (anyone, one hour after the accept) closes an unfinished dare: if exactly
one side had opened, that side wins by forfeit (`DuelForfeited`); if neither had, nobody is paid.

**Private recap.** At `openSack` the contract shares four values with the guest's key only (`recapHandles(id)`):
where Krampus was (trap), where the jackpot was (treat), their rank (1 + elves strictly ahead), and an ambush bitmask
(bit `r` set when an elf's bell put Krampus into the guest's round-`r` gift; the check is `origin != slot`, so a re-plant onto a gift that already held Krampus is not flagged). A challenger reads the dare they sealed
through `dareHandles(id)`.

## Why it has to be encrypted

The judging question is "would the game break if this were public?". The adversary is **the player** (and anyone
reading the chain). The elves are FHE code; hiding things from *you* is the point.

| If this were public… | …the game breaks | How it stays private |
|---|---|---|
| the sack | you read storage, see where Krampus is, and only reach when it is safe | 16 `euint8` ciphertexts from `FHE.randEuint8`; the contract computes on them blind |
| where your sure Krampus and jackpot hide | you stay by the fire before the Krampus gift and reach for the jackpot gift; the bell and the timing of "stay" stop being decisions | the house layout is drawn inside FHE, and all four of your gifts are rewritten with `FHE.select`, so even the write pattern says nothing; you can read the places only after `openSack` |
| the hiding places a friend sealed for you | you sit out their Krampus and wait for their jackpot, and the dare is solved | two `euint8` inputs with a proof; the challenger can read them, you only after your own `openSack` |
| the elves' hauls and stop thresholds | you would know exactly when the elves stop, who leads, and when you are the target, so staying becomes arithmetic | hauls are `euint8`; `FHE.lt(haul, threshold)` per elf; the leader is an encrypted argmax; you get only a private "which elf leads" whisper |
| where a re-planted Krampus went | the targeted seat simply stays and dodges him | an **oblivious write**: every candidate slot is rewritten with `FHE.select`, only the chosen one becomes Krampus |
| your rival's haul in a dare | the second player knows exactly what to beat and when it is safe to stop | each haul is readable only by its own player; the comparison happens under FHE and only the outcome is decrypted |
| the elf gifts both dare games share | the rival would know every elf gift and threshold in advance | the rival's game reuses the challenger's handles, which stay contract-only; both reveals are locked until the dare is settled or voided |
| your stays and your payout | spectators read your strategy and your winnings | reach/stay is an encrypted input (every seat *looks* like it reached, at identical gas); the payout is an ERC-7984 transfer |

What becomes public: the winning seat of each game, and in a dare the outcome (who won, or a tie decided by the coin).
A losing seat's haul is never decrypted unless its player reveals the sack.

**Who can decrypt what (ACL).**

| Value | Contract | Guest | Public |
|---|---|---|---|
| sack slots, original draws | ✓ | – | only after the guest's `revealSack` |
| the guest's four base draws (before the hiding places were written) | ✓ | – | never as such (the revealed gifts show them outside the hiding places) |
| hiding places: where the guest's Krampus and jackpot are (trap, treat) | ✓ | ✓ after `openSack` | only after `revealSack` |
| the guest's rank and ambushed rounds | ✓ | ✓ after `openSack` | – (derivable from a revealed history) |
| a sealed dare (the rival's trap and treat) | ✓ | challenger: from `offerDuel` on; rival: after their own `openSack` | only after the rival's `revealSack` |
| guest haul, bell, stay flag, own slot events | ✓ | ✓ | only after `revealSack` |
| elf hauls, thresholds, elf moves | ✓ | – | only after `revealSack` |
| elf whisper (which elf leads) | ✓ | ✓ | – |
| winning seat | ✓ | – | ✓ after `openSack` |
| dare outcome | ✓ | – | ✓ after both sacks are open |
| the other duellist's haul | ✓ | – | only if that player reveals, after the dare is settled or voided |
| payout amount | token | ✓ | – |

## Fairness, and how to check it

- **Randomness:** gifts and elf temperaments come from on-chain `FHE.randEuint8` with power-of-two bounds (16 and 8), so there is no modulo bias. The house hiding places are the one exception: one 8-bit draw mod 12, so four placements have 22/256 and eight have 21/256, within 0.3 points of uniform. A dare's tie coin is `FHE.randEbool`. The odds are contract constants and are printed on the site.
- **Decided before play:** a dare is sealed before round 1 and a sack's paid slot is taken when it is filled, so nobody can choose which sacks to offer or to open after seeing how they went.
- **Winner and dare outcome:** both are computed under FHE and made publicly decryptable. Anyone can fetch the KMS proof and call `crown` / `settleDuel`, which verify it with `FHE.checkSignatures`, once.
- **Full replay (opt-in):** `revealSack` makes every original draw, event, bell plan, the elves' thresholds, the final hauls and the hiding places publicly decryptable. The replay ([`shared/replay.ts`](contracts/shared/replay.ts), used by the tests, the verify page and the CLI verifier) re-derives every elf reach/stay from its threshold, checks every elf bell plan against the aim-at-the-leader rule, checks every event and all four hauls, and requires the replayed winner to equal the crowned one. `checkLayout` checks that the trap's gift was drawn as 0 and the treat's as 15.
- **No house peeking:** the elves are not an off-chain bot. Their moves, and the house hiding places, are computed inside FHE, so even the deployer cannot see them. There is no owner, admin, pause or withdraw function.

## Live on Sepolia

| | |
|---|---|
| KrampusSack v6 | [`0xA991EB979262100FE12F1D9f29A101c78212eA7b`](https://sepolia.etherscan.io/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b) (block 12339863) · [Sourcify](https://repo.sourcify.dev/11155111/0xA991EB979262100FE12F1D9f29A101c78212eA7b) |
| Prize token | cUSDTMock (ERC-7984) [`0x4E7B06D78965594eB5EF5414c357ca21E1554491`](https://sepolia.etherscan.io/address/0x4E7B06D78965594eB5EF5414c357ca21E1554491), treasury funded with 1,000,000 test cUSDT |
| Games / dares | 12 games, 2 settled dares as of block 12340005 so far: every transaction in [docs/PROOF.md](docs/PROOF.md); live counters on the site's [Hall of crowns](https://krampus-sack.vercel.app/#hall) |
| Showcase | dare [/duel/1](https://krampus-sack.vercel.app/duel/1) · revealed game [/verify/1](https://krampus-sack.vercel.app/verify/1) |
| Earlier versions | retired; v1–v5 (v5 was `0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`) and their games are recorded in [`contracts/deployments-public/`](contracts/deployments-public/) |

**Dare #1, played from the CLI with `DARE=2,4`** ([full log](contracts/deployments-public/sepolia-v6-duel-1.txt)). Both players drew from the same 12 elf gifts. The challenger hit the jackpot and led with 20, then reached once more and met the Krampus the house had hidden in gift 4. The rival walked into the Krampus the challenger had sealed into gift 2, stayed with 2, and won.

| step | who | tx | gas | what only that player saw |
|---|---|---|---|---|
| newGame #1 | challenger | [`0xfff1041a…`](https://sepolia.etherscan.io/tx/0xfff1041a31c3aa3070fa4a4e10ca9a97d471c2ee1255a2fd9b51ea63184258e4) | 10.56M | 16 sealed draws; the house hides Krampus and the jackpot among the challenger's 4 gifts |
| offerDuel #1 | challenger | [`0x2890f94a…`](https://sepolia.etherscan.io/tx/0x2890f94ae9cb8f1c9988695d7e0fd4150a70a2daae0616a4a7a9786019243741) | 1.17M | sealed dare: Krampus in the rival's gift 2, jackpot in gift 4 (2 encrypted euint8) |
| acceptDuel → #2 | rival | [`0x47d9a973…`](https://sepolia.etherscan.io/tx/0x47d9a97317dd6b4def65b27ba5556a0eed22f5f11909b74657bb9eb78ebe5479) | 7.87M | the 12 elf-gift handles are identical; the rival's 4 gifts are fresh ciphertexts |
| round 1 | challenger | [`0xd80d6be2…`](https://sepolia.etherscan.io/tx/0xd80d6be22f3c99899f110201c6ba9a5594d365874c8c404352554e1a9abe26c6) | 9.44M | Krampus, bell rang |
| round 1 | rival | [`0x031f9340…`](https://sepolia.etherscan.io/tx/0x031f9340b1a4e47659644b3268b2bb0b1231b4d0a76bdb3606664207e82d387d) | 9.44M | Krampus, bell rang |
| round 2 | challenger | [`0x0d27c30f…`](https://sepolia.etherscan.io/tx/0x0d27c30f7e4f3d29470c0cc0160f9f1f395d6c8b9c8bd81aaa0515dc6d4a5bff) | 9.36M | big gift, haul 5 |
| round 2 | rival | [`0x52b459c6…`](https://sepolia.etherscan.io/tx/0x52b459c64f1297d84f978504d76df814c8dfc322812a02c33eb682ce473248d1) | 9.36M | the dare's Krampus in gift 2, no bell left: haul gone |
| round 3 | challenger | [`0x74ce7b9d…`](https://sepolia.etherscan.io/tx/0x74ce7b9d5f89fedcf703e9d365288e239b7b17e915961593ae0b924564a44de7) | 9.36M | jackpot, haul 20 |
| round 3 | rival | [`0xc8a56e2b…`](https://sepolia.etherscan.io/tx/0xc8a56e2bf13adfec3aa64e4ffa2abe700bd940bc33b3ec6ea49237e904a96ac6) | 9.36M | stays by the fire, haul 1 |
| round 4 | challenger | [`0x4a1345ca…`](https://sepolia.etherscan.io/tx/0x4a1345caaf356e2c477d59113de2de0c46497191f0ff9a5ea214eea1dfe6e12a) | 8.28M | reaches once more into the house's hidden Krampus (gift 4): haul gone |
| round 4 | rival | [`0xbd502a0b…`](https://sepolia.etherscan.io/tx/0xbd502a0bc90271b57a9b03f18dfe26930d50fda066710dc68954bdeb9c7cde57) | 8.28M | stays, haul 2 |
| openSack #1 | challenger | [`0xc0f04fc0…`](https://sepolia.etherscan.io/tx/0xc0f04fc03d5d019ddb364e7c3eadc87e4af6fa64bd2c3eb046bac9d83c52809b) | 2.00M | private recap: Krampus in gift 4, jackpot in gift 3, 3rd of 4 |
| openSack #2 (judges the duel) | rival | [`0x894d3ef4…`](https://sepolia.etherscan.io/tx/0x894d3ef458ae18fddf59609e4591b14784cfdf2bccd30a1d62d331062efc7d26) | 2.51M | private recap: Krampus in gift 2, jackpot in gift 4 (the dare) |
| settleDuel | anyone | [`0x51113b1c…`](https://sepolia.etherscan.io/tx/0x51113b1c8343a0afd83e828e1165ff2095f64b8a104a68287657d9d702be5505) | 1.50M | public: **rival won**, +30 cUSDT; the hauls (0 and 2) stay private |
| revealSack #1 / #2 | each player | [`0xce28b015…`](https://sepolia.etherscan.io/tx/0xce28b01536102280bc1a960648ffbf73398c77507ffcf8332258061177e06ed6) | 6.90M / 5.28M | opt-in; both replays match the chain |

Measured on Sepolia (Dec 2026): one FHE transaction 8–70 s depending on load, a user decrypt 3–6 s, a public decrypt ~3 s;
the one-off 20-value input encryption 20–40 s, done in the background before play.

## Security: we attacked it

Full report in [docs/SECURITY.md](docs/SECURITY.md). The attacks are tests in [`contracts/test/Attack.ts`](contracts/test/Attack.ts),
the v6 fixes are re-attacked in [`contracts/test/Fixes.ts`](contracts/test/Fixes.ts), and all of them run in CI.

| Attack | What stops it | Test |
|---|---|---|
| Read the sack from raw storage (`eth_getStorageAt`) | storage holds only handles; nothing but the winner is publicly decryptable before `revealSack` | `DEFENCE: raw storage only holds handles…` |
| Learn where your Krampus and jackpot hide before the game ends | the guest is allowed on trap and treat only at `openSack`; nobody else can read them, and they become public only at `revealSack` | `the recap is private: the guest reads trap, treat, rank and ambushes only after openSack…` |
| Pass the sack's own ciphertexts (a slot, an elf threshold, an elf haul) as your "move" so `FHE.allow(plan, guest)` hands them back | an empty proof is refused (`EmptyProof`); a real proof that doesn't contain the handle fails `FHE.fromExternal` | `DEFENCE: empty-proof injection…` |
| Send a move as the public `asEbool(true)` handle so everyone sees it (found by our suite, **fixed in v4**) | `playRound` requires an input proof | `DEFENCE (fixed in v4): a move can't go in the clear…` |
| Reuse game A's KMS proof to crown game B | proofs are bound to the winner handle | `DEFENCE: a KMS proof is bound to its game's winner handle` |
| Tell who stayed from the gas used | reach and stay, and every bell plan, cost identical gas | `DEFENCE: no gas side channel…` |
| Duel yourself from a second address: let a rival who plays first preview your paid game, or void, reveal one side and play the other with perfect information (confirmed by an independent review of v5, **fixed in v6**) | a duelled sack pays only through the dare prize, on both sides; a reveal while the partner is mid-game marks that game `tainted`, and its crown doesn't count | `FIXED J1: a duelled sack pays only through the duel…` · `FIXED J2: after a void, revealing taints the unfinished partner…` |
| Fill many sacks, read the hauls, and open only the best ones under the daily cap (independent review, **fixed in v6**) | the paid slot is taken when the sack is filled | `FIXED J3: the daily paid slot is taken at fill…` |
| Offer only sacks that went well, or never open a losing dare (independent review, **fixed in v6**) | a dare is sealed before round 1 (`TooLate`); a void pays the side that opened, by forfeit | `FIXED J4: a dare is sealed before round 1…` |
| Bank finished games and open them on a later day to dodge the cap (found by our suite, **fixed in v4**) | the paid slot belongs to the day the sack was filled | `EXPLOIT (Low): the 10-paid-games cap is per address…` |
| Accept your own dare, duel a rival's game, duel a revealed sack, seal twice, settle with a forged outcome | `OwnSack`, `DuelTaken`, `SackPublic`, `AlreadyOffered`, `FHE.checkSignatures` | `Duel.ts` guards |
| Forge a history that the verify page accepts | the replay re-derives elf moves and checks every event, haul and both hiding places | `DEFENCE: the replay rejects forged histories…` |
| Overflow a haul or a payout | max haul 60 < 256 (an elf with four jackpots; the guest's is at most 46, since one of its gifts is a sure Krampus); 60 × 3 cUSDT fits `euint64` | `DEFENCE: hauls cannot wrap…` |

Known, accepted limits (testnet): the daily cap is per address, so fresh burners get around it; the dare prize has no
cap, so a sybil pair can farm it (the same as farming with burners); an under-funded treasury would pay an encrypted 0;
the faucet is rate-limited per address, per IP and by a shared on-chain budget, but a determined bot can still spend it.
Details and the reasoning in [docs/SECURITY.md](docs/SECURITY.md).

## How it fits the judging criteria

One line per criterion, with evidence, in [JUDGE.md](JUDGE.md).

| Criterion | In one line |
|---|---|
| Gameplay & UX | Push-your-luck where your four gifts always hide a sure Krampus and a sure jackpot, so the bell and the moment you stay are real decisions; elves that hunt the leader; **sealed dares** where a real person hides your Krampus; a private recap and a story of the night; one transaction per round, no wallet popups. |
| Confidentiality design | The game breaks if any of it is public (table above): sealed sack, hidden hiding places written obliviously, sealed dares, encrypted elf decisions, oblivious re-plant, winner-only reveal, dare hauls compared under FHE with only the outcome decrypted. |
| Fairness | On-chain `FHE.randEuint8`, published odds (and the one small mod-12 bias stated), dares and paid slots fixed before play, KMS-verified crown and dare outcome, opt-in full replay in the browser and from a terminal with no key. |
| Functionality | Live on Sepolia, solo games and dares played from the CLI and the browser; every transaction in [PROOF.md](docs/PROOF.md). |
| Demo | A real-person video (link above): a live round with the bell, sealing a dare, the private recap and the story of the night. |
| Code quality | 56 tests in CI (game rules, payouts, ACL, randomized replays, dares, hiding places, a 15-test attack suite, and the four independent-review exploits re-run against v6); one shared rules file for tests, verify page and CLI; source verified on Sourcify. |

## How it is built

**One transaction per round.** `playRound` resolves the guest and all three elves: reach/stay, the Krampus check, the
bell, the gift tier and value, the haul update and the oblivious re-plant into up to 3 slots ahead, plus the encrypted
leader between the guest and the elves and the elf whisper after them. That is about 150 FHE operations, under the
per-transaction HCU limits (20M total, 5M depth), and ~9.4M gas on Sepolia (the attack suite checks every
function against the 16.78M per-transaction gas cap). The whole contract compiles to 18,674 bytes of runtime code,
under the 24,576-byte limit.

**The move bundle: encrypt once, play four rounds.** Encrypting an input takes 8–25 s, too slow for every click. Before
the game, the browser encrypts all 20 possible moves (each round: reach, stay, bell plans 1–3) in one proof, shuffled
with `crypto.getRandomValues` so a handle's position says nothing about its value. Each round then costs one
transaction plus a ~5 s private decrypt. A dare's two hiding places are encrypted separately, with one proof.

**No wallet popups.** A burner key lives in the browser; `/api/drip` tops it up with test gas (sized to the current gas
price, rate-limited per address, per IP and by a shared on-chain budget). The SDK's EIP-712 decrypt permit is signed
silently by the burner.

**"Your eyes only" vs "what the chain sees".** The side panel shows your values next to the ciphertext handles the chain
holds, and every transaction is listed with a one-line note on what was and wasn't revealed.

## Repository

```text
contracts/
  contracts/KrampusSack.sol      the game: sack, hiding places, elves, payouts, dares, recap (one contract, no owner)
  contracts/mocks/…              ERC-7984 test token (local tests only)
  shared/replay.ts               clear-text rules replay + checkLayout: tests, verify page, CLI verifier
  test/KrampusSack.ts            game rules, payouts, ACL, randomized replays (15)
  test/Dare.ts                   hiding places, sealed dares, the private recap (8)
  test/Duel.ts                   dares: same elves, encrypted head-to-head, tie coin, void, guards (12)
  test/Fixes.ts                  the four independent-review exploits, re-run against v6 (6)
  test/Attack.ts                 attack suite (15)
  scripts/deploy.ts              deploy + fund the cUSDT treasury
  scripts/smoke.ts               a full solo game on Sepolia with a timed proof log (OFFER=1 seals a dare)
  scripts/duel.ts                a full dare on Sepolia between two wallets (DARE=trap,treat)
  scripts/verify.ts              verify any revealed game, hiding places included, no wallet or key
  deployments-public/            every deployment and every logged game (v1–v6)
web/                             Next.js 16 + @zama-fhe/sdk 3.9.2 + viem
  src/lib/game.ts                the move bundle, transactions, decrypts, dares, the recap
  src/components/Game.tsx        the table, rounds, the dare picker, invites, results and the recap
  src/components/Verify.tsx      browser replay of a revealed game and the story of the night
  src/components/Duel.tsx        the public dare page
  src/components/OpenDares.tsx   the lobby's open dares
  src/components/Hall.tsx        live counters from contract events and tallies
  src/app/api/drip               gas faucet for burners
  src/app/api/relayer            relayer proxy (from the official SDK example)
docs/                            PROOF, VERIFY, SECURITY, video script, X thread, form answers
JUDGE.md                         the six criteria, one line each with evidence
```

## Reproduce it, step by step

```bash
# 1. tests (FHEVM mock, no network): 56 passing in ~4 min
cd contracts && npm ci && npx hardhat test

# 2. deploy your own on Sepolia and fund its treasury
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/deploy.ts --network sepolia

# 3. play a full solo game and a full dare from the CLI (timed proof logs)
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/smoke.ts --network sepolia
DEPLOYER_PRIVATE_KEY=0x… RIVAL_PRIVATE_KEY=0x… DARE=2,4 npx hardhat run scripts/duel.ts --network sepolia

# 4. verify any revealed game (no key)
GAME=<id> npx hardhat run scripts/verify.ts --network sepolia

# 5. the web app
cd ../web && npm ci
DRIP_PRIVATE_KEY=0x… NEXT_PUBLIC_SACK_ADDRESS=0x… NEXT_PUBLIC_SACK_DEPLOY_BLOCK=… npm run dev   # http://localhost:3460
```

## Known constraints

- The elves are on-chain FHE bots, not people; the human-vs-human mode is the dare (asynchronous, same elves).
- `revealSack` is opt-in and also publishes that game's bell plans, final haul and hiding places, which makes the payout derivable. If it is never called, only the winning seat is public.
- A challenger knows the hiding places they sealed and, after playing, what their own seat drew. That helps the rival only if the two collude, and then the only thing at stake is the dare prize.
- One duellist's reveal publishes the elf gifts and thresholds both games share. Together with the other player's public crowned seat and the dare outcome, an observer can narrow down the other player's moves. The other player's own hiding places stay sealed unless they reveal too.
- A tie is public: outcomes 1 and 3 say the hauls were equal before the coin picked a winner.
- Paid games are capped per address, and burners are free, so the cap is a speed bump on testnet, not sybil resistance. The dare prize is not capped at all. A mainnet version would use stakes (below).
- The burner key sits in `localStorage` (the site sends `X-Frame-Options: DENY`); treat it as a testnet toy wallet.

## Roadmap to mainnet

- **Staked dares:** both players escrow cUSDT with `confidentialTransferFrom`; the winner takes the pot. Collusion and sybils then net zero, and the house prize goes away.
- **Seasons:** a weekly sealed sack everyone can duel, with an encrypted running best (`FHE.max`) and only the champion revealed.
- **Real treasury accounting:** a public liability counter against the funded amount, so an empty treasury is reported without leaking any payout.

## Hackathon notes

Built for the Zama Developer Program Mainnet Season 5, "Confidential Gaming", 11–15 Dec 2026.
- v1 (11 Dec): the game, verify page, burner + drip, move bundle.
- v2–v3 (15 Dec): the winner's payout tripled under FHE; elves aim Krampus at the encrypted leader; reveal publishes thresholds and hauls; Sourcify verification; faucet fix.
- v4–v5 (15 Dec): duels on the same sealed sack; the attack suite and its fixes (input proof required, cap by fill day, rival paid only through the duel); the no-key CLI verifier; CI; Hall of crowns.
- v6 (15 Dec): hiding places (a sure Krampus and a sure jackpot among the guest's gifts, written obliviously); sealed dares; the private recap; the story of the night on the verify page; fixes for the four weaknesses an independent review confirmed on v5.

## License

MIT
