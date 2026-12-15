# Security: threat model, attack suite, known limits

**Not audited by a third party.** We attacked Krampus Sack ourselves, then had it attacked twice by independent AI review
agents that were not told what to expect. The history, in order:
- On 15 Dec 2026 we ran an attack suite against the contract, the replay rules and the web app: code review plus 15
  attack tests in the FHEVM mock ([`contracts/test/Attack.ts`](../contracts/test/Attack.ts)), then a design review of
  the duel feature. Fixed in v4 and v5.
- An independent review of v5 confirmed four exploits in the duel and the daily cap. Fixed in v6, each re-run as a test
  in [`contracts/test/Fixes.ts`](../contracts/test/Fixes.ts).
- An independent review of v6 (an FHE engineer who wrote exploit tests, plus a clear-text simulation that matches
  `replay()` on 3,000 games) found two Medium, one Low and two Info findings. **v7 fixes four of the five**; the fifth
  (a sybil playing both seats of a dare) cannot be fixed by a contract and is limited by a daily prize cap. Each fix has
  a test.
- A blind engineering review of v7 found one Low and three Info items (E-1, E-2, E-3, E-8). v7 is final for the
  event, so they are listed as open below with what limits them; the reviewer's front-running, proof-replay, double-payout,
  overflow and reentrancy attempts all failed.

**Bottom line:** the confidentiality design held against everything we and the reviewers tried: nobody read a value the
ACL table says they can't. Every finding the reviewers confirmed was economic (who gets paid, and when), a recap that
under-reported, or a claim worded too strongly; our own suite also found one self-inflicted leak (F-05, a move sent in the clear), fixed in v4.
The remaining limits are economic (sybils on testnet) or off-chain (faucet availability, the trust behind a replay), and
are listed below with the reasoning.

## The attack suite in numbers

60 tests run in CI. **44 of them are attack tests.** 40 show an attack being refused or detected. 2 refuse one attack
and document a known limit in the same test (a proven ciphertext can be reused across rounds; the paid-games cap is per
address, so a fresh burner is paid). 2 only document a known limit (an under-funded treasury pays an encrypted 0; the
replay alone trusts its decryption source). The documented limits are listed under "Known, accepted limits". The other 16 check
the game rules (draws, elves, payouts, hiding places, the dare comparison). Each row names its test files; the
test names are in the tables further down.

| Category | What is tried | Tests | Where |
|---|---|---|---|
| ACL / privacy | read the sack, the elves, another player's haul, your own hiding places before `openSack`, the layout your dare rival sealed, raw storage | 9 | `Attack.ts` (2), `Dare.ts` (2), `Duel.ts` (2), `KrampusSack.ts` (3) |
| Input-proof injection | contract-owned handles passed as a move with an empty proof, type confusion, a move sent as the public `true` handle, out-of-range dare values | 4 | `Attack.ts` (3), `Dare.ts` (1) |
| Out-of-order calls | ghost game, crown before open, open twice, play after open, seat 4, a stranger's reveal, crown twice | 2 | `Attack.ts`, `KrampusSack.ts` |
| KMS proof binding | crown game B with game A's proof; settle a dare with a forged outcome | 2 | `Attack.ts`, `Duel.ts` |
| Overflow | wrap a haul or a payout | 1 | `Attack.ts` |
| Gas side channel | tell reach from stay, or one bell plan from another, by gas | 1 | `Attack.ts` |
| Gas cap | a transaction over the EIP-7825 per-transaction cap (16,777,216) | 2 | `Attack.ts`, `Dare.ts` |
| Replay forgery | a forged history the verify page would accept (fake jackpot, re-plant with no bell, forged threshold, tampered event or haul, elf that reached past its threshold, wrong bell aim) | 6 | `Attack.ts` (3), `KrampusSack.ts` (3) |
| Economic exploits | every exploit the reviewers confirmed (J1–J4 on v5, M-1 and L-1 on v6), the daily caps, an under-funded treasury, a duelled sack paying at open | 12 | `Fixes.ts` (8), `Attack.ts` (2), `KrampusSack.ts` (1), `Duel.ts` (1) |
| Dare guards | accept your own sack, a second rival, duel a rival's game or a revealed sack, accept without an offer, seal twice, play while waiting for the rival, reveal before settling, void too early or after judging | 5 | `Duel.ts` |

## Who the attacker is

The game is built against **the player** and **anyone reading the chain**. The elves are FHE code, not a party with
secrets of its own, and the house (the deployer) has no admin powers after deployment.

| Attacker | Wants to | Main defence |
|---|---|---|
| The player | see the sack, where their own Krampus and jackpot hide, the elves' hauls or thresholds, or where Krampus went, to play perfectly | everything is `euint8` ciphertext. The ACL gives the guest only their own haul, bell, stay flag, slot events and a "which elf leads" whisper during play; the hiding places and the recap only at `openSack` |
| A chain reader / spectator | read a player's strategy or winnings | moves are encrypted inputs; every seat looks like it reached, at identical gas; payouts are ERC-7984 transfers |
| A dare rival (either side) | learn the other player's haul, the shared elf gifts, or the hiding places the other sealed for them | each haul is readable only by its own player; shared handles are contract-only; each sealed layout opens to the player it was sealed for only at their own `openSack` (its author can always read it); reveals are locked until the dare is settled or voided |
| A sybil (one person, many addresses) | farm payouts or dare prizes | a duelled sack pays only through the dare prize; paid slots are fixed at fill; 10 paid sacks and 5 dare prizes per address per day (a testnet speed bump) |
| A griefer | lock someone's reveal, strand a dare, snipe a forfeit, drain the faucet | dares are opt-in; an unaccepted dare can be cancelled; anyone can void an accepted dare 6 hours after the accept (the side that opened wins by forfeit only if the other side started and walked away); the faucet has per-address, per-IP and shared on-chain budgets |

## Findings and fixes

### Found by a blind engineering review of v7 (open; v7 is final for the event)

A blind reviewer (an FHEVM engineer lens, who had not read the earlier reports) attacked v7 on 15 Dec 2026 with 7 probe
tests in the mock and a 120,000-dare clear-text simulation. Every finding is Low or Info. v7 is the submitted contract
and is not redeployed, so these are listed as open, with what limits them and the fix a v8 would make.

| ID | Sev | Finding on v7 | What limits it | Fix for a v8 |
|---|---|---|---|---|
| E-1 | Low (griefing) | **A no-show accept burns the challenger's daily paid slot.** The slot is taken at fill; once anyone accepts, the challenger's sack is never paid at `openSack`; there is no cancel after an accept; and a void pays no forfeit when the accepter never played (the L-1 rule). | It costs the griefer an `acceptDuel` transaction (~9.6M gas on Sepolia). The challenger loses one of 10 daily paid slots, not funds, and can still play the sack and win the dare if the accepter plays. | Release the challenger's paid slot when a dare is accepted. |
| E-2 | Info | **Second-mover option.** The first sack to open makes its winner seat public at once. The other player, still at round 0, can read it and choose to play or walk away, and walking away at round 0 pays no forfeit. | In the reviewer's 120,000-dare simulation the information is worth at most 0.25 percentage points of win rate, and walking away earns the walker nothing (the dare is just called off). | Make the crowned seat of a duelled sack public only after the dare is judged. |
| E-3 | Info (documented) | **A tie tells each player the other's haul.** Outcomes 1 and 3 mean "hauls equal, decided by the coin", so each player learns the other's exact haul (equal to their own). | Already listed under "Corrected claims" and in the limits below. The docs say the dare publishes who won **or a tie**. | Fold the coin into the comparison under FHE so only a winner is decrypted. |
| E-8 | Info (design and docs) | **The "sure jackpot" is not sure.** An elf's bell can re-plant Krampus onto the gift that held your jackpot (`_replant`). The test name already says so ("…unless an elf ambushed that gift"). | The recap's ambush bits show when it happened. The docs now say "a jackpot is hidden among your 4 gifts (an elf's bell can still drop Krampus on top of it)". | None needed; it is part of the game. Only the wording was wrong. |

The same review flagged three tooling and test items outside the contract, now fixed: `scripts/verify.ts` named the
house as the author of a v7 challenger's layout (it now names who sealed the places, replays older deployments with the
chase rule off, and recomputes a settled dare's outcome from both revealed hauls); the gas-cap tests asserted on mock
gas, which is 2.4–4.2× below Sepolia (the test now says so and requires 3× headroom on a round; the Sepolia receipts
are in the README); and a loop in the symmetric-dare test asserted nothing (it now checks the published outcome against
both hauls).

**What the reviewer tried and could not break (refuted):**
- **Front-running an accept.** A `cancelDuel` and an `acceptDuel` in the same block: exactly one lands. If the cancel
  wins, the sack keeps its house layout and stays paid. A second accepter reverts `DuelTaken`; no layout is written.
- **Proof replay.** Dare A's `settleDuel` proof cannot settle dare B, and a `crown` proof cannot settle a dare: both
  revert in `FHE.checkSignatures` (the proof is bound to its handle). A second settle reverts on state.
- **The dare state machine.** The challenger cannot play, open or reveal before an accept or cancel
  (`WaitingForRival`); nothing can be re-offered (`AlreadyOffered`); a rival's game cannot be duelled; a cancelled dare
  cannot be accepted; a judged dare cannot be voided.
- **Double payout.** No path pays a duelled sack at `openSack`; the dare prize and the forfeit are exclusive by
  `DuelState` and both go through the same capped `_payPrize`.
- **Overflow.** The largest possible haul is 60 (an elf) or 46 (the guest), inside `euint8`; the largest payout fits
  `euint64`.
- **Reentrancy.** Status is set before every external call; ERC-7984 `confidentialTransfer` has no receiver hook, and
  the token address is immutable.

The reviewer measured HCU with `fhevm.computeTransactionHCU`: `playRound` uses 9.37M of the 20M per-transaction HCU
limit (47%) and 2.01M of the 5M depth limit (40%); `newGame` 2.89M (14%), `acceptDuel` 2.05M (10%).

### Found by an independent review of v6, fixed in v7

The reviewer reproduced each one in the FHEVM mock or in a clear-text simulation that matches `replay()` on 3,000
games. v7 was deployed on 15 Dec 2026 (`0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F`, block 12340966) with these fixes.

| ID | Finding on v6 | Fix in v7 | Test |
|---|---|---|---|
| M-1 | A sack opened solo was paid; a second address could then `acceptDuel` it and never play, and `voidDuel` paid the challenger +30 by forfeit. Past the daily cap, each sack still minted 30 (test-token farming). | A sealed dare **waits for its rival**: `playRound` reverts `WaitingForRival` until someone accepts, so the challenger can't open a paid sack and then collect a dare prize on it. `cancelDuel` withdraws an unaccepted dare and the sack becomes a normal (paid) solo game. Dare prizes are now capped at 5 per address per day (`DUEL_PRIZES_PER_DAY`, `duelPrizesOn`). | `FIXED M-1 (v7): a sealed dare waits for its rival, so a challenger can't open for a paid payout and then let a second address collect the duel prize; cancelling makes it a paid solo game` · `duel prizes are capped at DUEL_PRIZES_PER_DAY per address per day (later wins still count, unpaid)` |
| M-2 | One dare layout dominated (Krampus in the rival's gift 3, jackpot in gift 4). In simulation the rival's best reply won 39–42% against it, so a dare was about 60/40 for the challenger. | **Symmetric dares.** The rival now seals where Krampus and the jackpot hide in the challenger's sack when accepting (`acceptDuel(id, trap, treat, proof)`), and the challenger's four gifts are rewritten obliviously from their draws at that moment (they have not played yet). Both play the same 12 elf gifts, the same other draws and the same elves, each against a layout the other chose. Neither seat has the edge by construction. | `v7 symmetric dare: each player meets the hiding places the other sealed; the rival reads what they sealed; both replay FAIR` |
| L-1 | The forfeit window started at the accept. A stranger could accept the dare of a challenger who had gone idle, finish, and void an hour later for +30. | A void pays a forfeit **only if the other side started playing and walked away** (`round > 0`). If the other side never played a round, the void just calls the dare off: no winner, no prize. `DUEL_WINDOW` is now 6 hours. | `FIXED L-1 (v7): accepting the dare of a challenger who is away collects nothing: the void calls it off with no prize` · `FIXED J4: … a rage-quitting rival hands the prize to the challenger` (the forfeit still pays when the other side started) |
| I-1 | The recap's ambush bits tested `origin != slot`, so a re-plant onto a gift that already held 0 (usually the sure Krampus) was not flagged: about 37% of ambushes went unreported. | The ambush bit is set **by the re-plant itself**, inside `_replant`, from the elf's encrypted plan. The recap and the replay now agree exactly. | `every fresh sack hides one Krampus and one jackpot among the guest's 4 gifts (house places, checked after reveal)`, which asserts the decrypted ambush bits equal the replay's for every game |
| I-2 | A player who controls both seats of a dare knows both layouts, and those crowns count in the Hall. | **Still open**, limited by the daily prize cap (below). | `duel prizes are capped at DUEL_PRIZES_PER_DAY per address per day …` |

**I-2, still open.** One person can always play both seats of a dare from two addresses, and then they know both
layouts: the one they sealed for the "rival" and the one the "rival" sealed for them. No contract can tell two addresses
of one person apart. What limits it: a dared sack is never paid at `openSack` (only the dare prize), the dare prize is
capped at 5 per address per day, and the cap and every address are visible on-chain (`duelPrizesOn`). On testnet this is
the same order of farming as fresh burners. Staked dares (README, roadmap) would remove the incentive: a sybil would only
move their own stake between their own addresses.

**Also changed in v7 (game design, from a blind playtest).** A playtester beat the elves twice and called them soft. In
v7 an elf keeps reaching while it is behind the leader, as well as while it is below its hidden stop threshold
(`FHE.or(FHE.lt(haul, threshold), FHE.lt(haul, best))`). In a 100,000-game clear-text simulation this cut a careful
guest's win rate against the elves from about 69% to about 57%. The replay rules changed in the same commit. Test:
`v7 elves chase the leader: behind the top haul an elf keeps reaching past its threshold; level with it, it stops`.

### Confirmed by an independent review of v5, fixed in v6

Each was demonstrated against v5 by the reviewer's probes (J1–J4). `Fixes.ts` replays the same moves against v6 and
asserts that they no longer pay.

| ID | Severity | Finding | Fix in v6 and test |
|---|---|---|---|
| H-1 (a) | High | v5's D-01 fix covered only a challenger who played first. A rival on a second address who plays first sees, in their own unpaid game, the same draws and elves the challenger will meet. They can then play the challenger's **paid** game with a preview. | A duelled sack pays only through the dare prize, on both sides (`openSack` pays only if `g.paid` and nobody has accepted the sack). `DUEL_PRIZE` rose from 15 to 30 cUSDT. (In v6 a challenger who opened before anyone accepted was still paid; v6's M-1 abused that, and in v7 a sealed sack can't be played until it is accepted or cancelled.) Test: `FIXED J1: a duelled sack pays only through the duel, so a sybil rival who plays first previews nothing worth money` |
| H-1 (b) | High | After a void, one side's `revealSack` makes the shared draws and elf thresholds public. If the other side is still at round 0, they play with perfect information (the reviewer's probe: a 93 cUSDT paid game) and their crown reaches the Hall. | If a partner reveals while the other game is still `Playing` (only possible after a void), that game is marked `tainted`: its crown does not count in `crowns`, and as a duelled sack it is never paid. View: `gameFlags(id) → (paid, tainted)`. Test: `FIXED J2: after a void, revealing taints the unfinished partner: its crown doesn't count and it is unpaid; the side that opened wins by forfeit` |
| M-1 | Medium | The daily paid slot (10 per address per day) was spent at `openSack`. The guest can decrypt each finished haul first, so a player could fill many sacks, play them all and open only the best ten. | The slot is taken when the sack is filled (`_fill` sets `g.paid`), in fill order. Opening order changes nothing. Test: `FIXED J3: the daily paid slot is taken at fill, so opening the best hauls first gains nothing` |
| M-2 | Medium-Low | `offerDuel` was allowed after the challenger had opened and crowned, so a player could offer only sacks that went well. And a rival who feared a loss could simply never open: the void paid nobody. | A dare must be sealed before round 1 (`TooLate` otherwise). `voidDuel` (anyone, after the window) pays the prize to the side that opened if exactly one did (`DuelForfeited`), so refusing to open a losing sack gains nothing. A void where neither side opened still pays nobody. (v7: the window is 6 hours, and the forfeit needs the other side to have started; see L-1 above.) Tests: `FIXED J4: a dare is sealed before round 1 (no offering a sack you already know is good); a rage-quitting rival hands the prize to the challenger` · `a void where neither side opened pays nobody` |

Two hygiene items from the same review were also applied in v6: the payout is now `select(win, mul(h, 3·UNIT), mul(h, UNIT))`
with scalar multiplications instead of an encrypted × encrypted `FHE.mul`, and the redundant persistent `allowThis` on the
payout and prize handles is gone (the transient grant to the token is enough).

### Found by our own suite and design review (v4, v5)

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-05 | Info → **fixed in v4** | With an empty input proof, `FHE.fromExternal` accepts any handle the caller is already allowed on, including the public trivial `asEbool(true)` / `asEuint8(0)` that every guest is allowed on. A move could go "in the clear" (self-inflicted leak). | `playRound` reverts `EmptyProof` without a proof; so does `offerDuel`. Test: `DEFENCE (fixed in v4): a move can't go in the clear…` |
| F-03 | Low → **fixed in v4, completed in v6** | The paid-games cap was counted on the day a sack was *opened*: a player could bank finished games and open the best ones on later days. | v4 counted the day the sack was *filled*; v6 takes the slot itself at fill (M-1 above). Sybils (fresh burners) still get around a per-address cap; see limits. Test: `EXPLOIT (Low): the 10-paid-games cap is per address…` |
| D-01 | High in the duel design → **partly fixed in v5, completed in v6** | In a duel the challenger has seen what their own seat drew. A player who accepts their own duel from a second address knows part of the sack and could farm a big payout on the rival game. | v5 stopped paying the rival's own game; the independent review showed the reverse direction was still open (H-1). v6 pays a duelled sack, on either side, only through the dare prize. Test: `a duelled sack pays nothing at open on either side…` |
| D-02 | Medium → **fixed in v5** | Anyone could accept *any* unrevealed sack as a duel and then never play. `revealSack` reverts while a duel is open, so a stranger could lock someone's reveal and verify page forever. | Dares are opt-in (`offerDuel`, guest only; `acceptDuel` reverts `NotOffered` otherwise), and anyone can void a dare that is not judged within the window after the accept (`voidDuel`; one hour in v5–v6, 6 hours in v7), which unlocks both reveals. Tests: `offer guards…`, `an abandoned duel can be voided after the window…` |
| G-01 | Game logic → **fixed in v5** | The elves' target was an argmax with ties to the guest. With everyone at 0 in round 1, the "leader" was the guest, so any elf bell in round 1 re-planted Krampus into the guest's next slot. | The target's ties now go to the later seat: the guest is targeted only when strictly ahead of every elf. Mirrored in the replay rules. Test: `elves target the guest only when the guest is strictly ahead…` |
| F-01 | Medium (off-chain) → **mitigated** | `/api/drip` paid any address with a flat 0.004 SepETH and an in-memory per-IP limit, so a bot could drain the faucet and stall new players. | The drip is sized to the current gas price (60M gas ×1.5, clamped to 0.0015–0.02), and there is a shared budget read from the chain: at most 30 drips per 100 blocks (the faucet's own nonce). Errors return JSON with a retry hint. |
| F-11 | Info → **fixed** | No anti-framing headers, while the burner key lives in `localStorage`. No XSS sink was found. | `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `nosniff`, a strict referrer policy. |
| F-05b | Client bug → **fixed** | If a round's receipt timed out after the transaction landed, the retry re-sent the previous round's handle. | On error the client re-reads `gameInfo`, and if the round advanced it moves on instead of retrying. |

### Corrected claims

These were wrong in our own docs or commit messages and were caught by the blind reviews. The docs now say the
correct thing.
- **"The payout amount is never in the clear."** The x3/x1 multiplier is selected under FHE, but it becomes public as
  soon as the winning seat is crowned. The amount stays private only because the haul does.
- **"Sourcify full match."** Sourcify returns `match`, a partial match. With `bytecodeHash: "none"` in the compiler
  settings an exact match is impossible. The source is verified; "full" was wrong.
- **"Both games of a dare share all 16 draws."** Since v6 they share the 12 elf gifts, the base draws and the elf
  thresholds; each player's four gifts are rewritten with a layout.
- **The tie.** v5's README said a duel tie "never leaks that the hauls were equal". That was wrong. Outcomes 1 and 3 both mean
"tie, decided by Krampus's coin" (`FHE.randEbool`), and they are public. Each player learns that the other's haul
equalled their own; since each knows their own haul, that tells them the other's. Spectators learn only that the two
were equal. The docs now say so.

## Attacks the contract defends against (tests in CI)

| # | Attack | Result | Test |
|---|---|---|---|
| 1 | Read the private `_games` mapping with `eth_getStorageAt` | only handles; none of them publicly decryptable before `revealSack` except the winner | `DEFENCE: raw storage only holds handles…` |
| 2 | User-decrypt the sack, the elves' hauls / thresholds / moves, or another guest's values | refused by the ACL, exactly as the README table says | `DEFENCE: the guest cannot user-decrypt…` |
| 3 | Read your own hiding places, rank or ambushes before the sack is open; read someone else's at any time before reveal | refused: the guest is allowed on them only at `openSack`; strangers never; public only after `revealSack` | `the recap is private: the guest reads trap, treat, rank and ambushes only after openSack; nobody else before reveal` |
| 4 | As either duellist, read the hiding places the other sealed for you before your sack is open, or read the other's haul | refused until your own `openSack`; the other's haul never | `the rival learns the challenger's hiding places only when their own sack is open; the challenger never sees the rival's haul` · `v7 symmetric dare: …` |
| 5 | Pass a sack slot, an elf threshold or an elf haul as your "move" so `FHE.allow(plan, guest)` hands it back | reverts (`EmptyProof`; with a real proof, the handle isn't in it) | `DEFENCE: empty-proof injection…` |
| 6 | Type confusion: an `euint8` handle as the `ebool` reach | reverts in the FHEVM executor | `DEFENCE: type confusion…` |
| 7 | Crown game B with game A's KMS proof | reverts: a proof is bound to its winner handle | `DEFENCE: a KMS proof is bound…` |
| 8 | Out-of-order calls: ghost game, crown before open, open twice (double payout), play after open, seat ≥ 4, a stranger's reveal | all revert; a second reveal is a no-op | `DEFENCE: out-of-order calls revert…` |
| 9 | Tell who stayed, or which bell plan, from the gas used | identical execution gas for reach/stay and every plan | `DEFENCE: no gas side channel…` |
| 10 | Overflow a haul or a payout | max haul 60 < 256 (an elf with four jackpots; the guest's is at most 46, since one of their gifts is a sure Krampus); 60 × 3 cUSDT fits `euint64` | `DEFENCE: hauls cannot wrap…` |
| 11 | Make a transaction too big for the chain | every function fits the EIP-7825 cap (16,777,216 gas), checked in the mock (mock gas: newGame 2.56M, a round ~4.2M, acceptDuel 2.42M, openSack 0.93M; Sepolia receipts run 2.4–4.2x higher, e.g. newGame 10.58M on v7) | `DEFENCE: every transaction fits…` · `house places, dare and recap stay inside the gas cap…` |
| 12 | Forge a history the verify page accepts (fake jackpot, re-plant with no bell, forged elf threshold, missing values) | the replay rejects it; `checkLayout` also rejects hiding places that don't match the draws | `DEFENCE: the replay rejects forged histories…` |
| 13 | Raw calls the web client never sends (plans 0, 4, 200, 255; stay then reach; reach after Krampus) | contract and replay agree; replayed winner = crowned winner | `DEFENCE: contract and replay agree…` |
| 14 | Dare guards: accept your own sack, a second rival, duel a rival's game, duel a revealed sack, accept an un-offered or cancelled sack, seal twice, seal without a proof, play a sealed sack before the accept, cancel someone else's dare or an accepted one, settle before judging, settle with a forged outcome, settle twice, void a judged dare | all revert (`WaitingForRival`, `NotOffered`, `NotYourGame`, …) | `Duel.ts`, `Fixes.ts` |
| 15 | Seal out-of-range or clashing hiding places | normalised: `& 3`, and a clash moves the jackpot one gift on | `dare values are normalised: 7 becomes 3, and a clash moves the jackpot one gift on` |

Reasoning-only checks (the mock can't show these):
- **No reentrancy surface.** `openSack` sets the status before its only external call; `settleDuel` and `voidDuel` set the dare state before theirs. ERC-7984 `confidentialTransfer` has no receiver hook. The token address is immutable.
- **No rollback of bad luck.** The contract never branches on an encrypted value and decrypts nothing inside a transaction, so a guest contract can't "revert if the draw was bad". Simulating with `eth_call` reveals nothing.
- **Unpredictable randomness.** `FHE.randEuint8(16)` / `(8)` and `FHE.randEbool()` (the tie coin) use power-of-two bounds (no modulo bias) and a fresh seed each call; values come from TFHE's oblivious PRF. The house hiding places reduce one `FHE.randEuint8()` mod 12: four of the 12 placements have 22/256, eight have 21/256.
- **An oblivious layout write.** `_hide` rewrites all four of the guest's slots with nested `FHE.select`s, whatever the layout, so the set of written slots is the same for every sack. Nobody, the guest included, is allowed on the base draws.
- **Shared handles in a dare.** The rival's game reuses the challenger's elf-gift, base-draw and threshold handles, which only the contract can use. At the accept, the challenger's four gifts are rewritten from their base draws with the rival's layout; the challenger is still at round 0 (`WaitingForRival`), so nothing they saw depends on the old layout. Re-plants write new handles into each game's own slots, so neither game can change the other's.
- **No admin keys.** No owner, withdraw, pause or upgrade. The deployer cannot take the treasury or change the rules.
- **No secrets in the repo.** `DRIP_PRIVATE_KEY` is server-only. CI uses `pull_request`, not `pull_request_target`, and has no secrets.

## Known, accepted limits (testnet)

- **Sybils and the cap.** Paid games are capped at 10 per address per day, and burners are free. On testnet the cap is a speed bump, not sybil resistance. A mainnet version would use stakes (README, roadmap).
- **A sybil can play both seats of a dare (I-2).** Then they know both layouts. Dare prizes are capped at 5 per address per day (later wins still count, unpaid), so a sybil pair earns at most that per address, the same order of farming as fresh burners. Staked dares would remove it.
- **A no-show accept costs the challenger a paid slot (E-1).** See above; the loss is one daily paid slot, not funds.
- **The first sack to open shows its winner seat (E-2).** The other player can see it before playing; worth at most 0.25 points of win rate in simulation, and walking away earns nothing.
- **The jackpot can be ambushed (E-8).** An elf's bell can drop Krampus on top of your jackpot gift; the recap shows it.
- **A sealed dare waits.** The challenger can't play until someone accepts. If nobody does, the challenger cancels (`cancelDuel`) and plays the sack solo, paid as usual. A keeper script keeps up to three dares open, so a visitor usually does not have to wait for a stranger.
- **One reveal narrows down the other player.** After a dare, either player's `revealSack` publishes the elf gifts and thresholds both games share. With the other player's public crowned seat and the outcome, an observer can narrow down that player's moves and haul. The other player's own hiding places stay sealed unless they reveal too.
- **A tie is visible.** Outcomes 1 and 3 say the hauls were equal before the coin chose a winner (see "Corrected claim").
- **Proof reuse.** A proven ciphertext can be sent again in a later round of the same game. Only the guest's own privacy is affected (equal handles in calldata say "same move"), and the web client never does it.
- **Empty treasury.** An under-funded treasury would pay an encrypted 0 while `SackOpened` says `paid=true` (ERC-7984 does not revert, by design, so it can't leak). The treasury holds 1,000,000 test cUSDT; a game pays at most 46 × 3 = 138, a dare prize is 30.
- **Faucet.** A determined bot can still spend it within the shared budget; the cost is test ETH and slower onboarding for a while.
- **Relayer proxy.** `/api/relayer` forwards SDK calls to Zama's testnet relayer (pattern from the official SDK example); path traversal and SSRF are blocked by a fixed base URL and a per-segment character check.
- **The replay is only as good as its decryption source.** The replay alone accepts any self-consistent history (test: `EXPLOIT (Info): replay alone accepts any self-consistent history, so the verdict is only as good as the decryption source`). The browser replay is safe because the SDK checks the KMS signatures, but the RPC and the code come from the site. The terminal verifier (`scripts/verify.ts`) runs with your own RPC and needs no key.
- **Elf bells on a seat that stayed.** The elves read hauls, not stay flags (stays are hidden even from their logic), so an elf can waste its bell on a seat that already left the table. That is intended.
