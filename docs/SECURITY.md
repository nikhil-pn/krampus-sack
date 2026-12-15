# Security: threat model, attack suite, known limits

**Not audited by a third party.** On 15 Dec 2026 we ran an attack suite against the contract, the replay rules and the
web app: code review plus 15 attack tests in the FHEVM mock ([`contracts/test/Attack.ts`](../contracts/test/Attack.ts)),
which run in CI with the rest of the suite. We followed it with a design review of the duel feature. An independent
review of v5 then probed the duel and the daily cap and confirmed four weaknesses. v6 fixes them, and
[`contracts/test/Fixes.ts`](../contracts/test/Fixes.ts) re-runs each exploit against v6. This page lists what was
tried, what held, what was found and what was fixed.

**Bottom line:** the confidentiality design held against everything we and the reviewer tried. Our own suite and design
review found five weaknesses, fixed in v4 and v5 (one of them, D-01, only partly). The independent review then confirmed
four exploits in the duel and the daily cap: two paths of one High finding (H-1) and two Medium ones (M-1, M-2). v6 fixes
all four. The remaining limits are economic (sybils on testnet, an uncapped dare prize) or off-chain (faucet
availability, the trust behind a replay), and are listed with the reasoning.

## Who the attacker is

The game is built against **the player** and **anyone reading the chain**. The elves are FHE code, not a party with
secrets of its own, and the house (the deployer) has no admin powers after deployment.

| Attacker | Wants to | Main defence |
|---|---|---|
| The player | see the sack, where their own Krampus and jackpot hide, the elves' hauls or thresholds, or where Krampus went, to play perfectly | everything is `euint8` ciphertext. The ACL gives the guest only their own haul, bell, stay flag, slot events and a "which elf leads" whisper during play; the hiding places and the recap only at `openSack` |
| A chain reader / spectator | read a player's strategy or winnings | moves are encrypted inputs; every seat looks like it reached, at identical gas; payouts are ERC-7984 transfers |
| A dare rival | learn the other player's haul, the shared elf gifts, or the hiding places sealed for them | each haul is readable only by its own player; shared handles are contract-only; the sealed dare opens to the rival only at their own `openSack`; reveals are locked until the dare is settled or voided |
| A sybil (one person, many addresses) | farm payouts or dare prizes | a duelled sack pays only through the dare prize; paid slots are fixed at fill; caps per address (a testnet speed bump) |
| A griefer | lock someone's reveal, strand a dare, drain the faucet | dares are opt-in, and anyone can void one after an hour (the side that opened wins by forfeit); the faucet has per-address, per-IP and shared on-chain budgets |

## Findings and fixes

### Confirmed by an independent review of v5, fixed in v6

Each was demonstrated against v5 by the reviewer's probes (J1–J4). `Fixes.ts` replays the same moves against v6 and
asserts that they no longer pay.

| ID | Severity | Finding | Fix in v6 and test |
|---|---|---|---|
| H-1 (a) | High | v5's D-01 fix covered only a challenger who played first. A rival on a second address who plays first sees, in their own unpaid game, the same draws and elves the challenger will meet. They can then play the challenger's **paid** game with a preview. | A duelled sack pays only through the dare prize, on both sides (`openSack` pays only if `g.paid` and nobody has accepted the sack). A challenger who opens before anyone accepts is still paid, since no partner existed while they played. `DUEL_PRIZE` rose from 15 to 30 cUSDT. Tests: `FIXED J1: a duelled sack pays only through the duel, so a sybil rival who plays first previews nothing worth money` · `a challenger who opens before anyone accepts is still paid…` |
| H-1 (b) | High | After a void, one side's `revealSack` makes the shared draws and elf thresholds public. If the other side is still at round 0, they play with perfect information (the reviewer's probe: a 93 cUSDT paid game) and their crown reaches the Hall. | If a partner reveals while the other game is still `Playing` (only possible after a void), that game is marked `tainted`: its crown does not count in `crowns`, and as a duelled sack it is never paid. View: `gameFlags(id) → (paid, tainted)`. Test: `FIXED J2: after a void, revealing taints the unfinished partner: its crown doesn't count and it is unpaid; the side that opened wins by forfeit` |
| M-1 | Medium | The daily paid slot (10 per address per day) was spent at `openSack`. The guest can decrypt each finished haul first, so a player could fill many sacks, play them all and open only the best ten. | The slot is taken when the sack is filled (`_fill` sets `g.paid`), in fill order. Opening order changes nothing. Test: `FIXED J3: the daily paid slot is taken at fill, so opening the best hauls first gains nothing` |
| M-2 | Medium-Low | `offerDuel` was allowed after the challenger had opened and crowned, so a player could offer only sacks that went well. And a rival who feared a loss could simply never open: the void paid nobody. | A dare must be sealed before round 1 (`TooLate` otherwise). `voidDuel` (anyone, one hour after the accept) pays the prize to the side that opened if exactly one did (`DuelForfeited`), so refusing to open a losing sack gains nothing. A void where neither side opened still pays nobody. Tests: `FIXED J4: a dare is sealed before round 1 (no offering a sack you already know is good); a rage-quitting rival hands the prize to the challenger` · `a void where neither side opened pays nobody` |

Two hygiene items from the same review were also applied in v6: the payout is now `select(win, mul(h, 3·UNIT), mul(h, UNIT))`
with scalar multiplications instead of an encrypted × encrypted `FHE.mul`, and the redundant persistent `allowThis` on the
payout and prize handles is gone (the transient grant to the token is enough).

### Found by an independent review of v6, open (not redeployed)

We chose not to redeploy on the last day: a v7 would reset the live record judges can check. All five reproduce in the
FHEVM mock or in a clear-text simulation that matches `replay()` on 3,000 games.

| id | Finding | Impact | Planned fix |
|---|---|---|---|
| M-1 | A sack opened solo is paid; a second address can then `acceptDuel` it and never play, and `voidDuel` pays the challenger +30 by forfeit. Past the daily cap, each sack still mints 30. | Test-token farming (cUSDT mock). | `acceptDuel` only while the challenger's sack is `Playing`; count duel prizes against the daily cap. |
| M-2 | One dare layout dominates: Krampus in the rival's gift 3, jackpot in gift 4. In simulation the rival's best reply wins 39–42% against it, and 63–66% against the kindest layout. | A dare is about 60/40 for the challenger, not a coin flip. | Give the rival the challenger's own house layout (true duplicate), or let both sides seal before either plays. |
| L-1 | The forfeit window starts at the accept. A stranger can accept the dare of a challenger who went idle mid-game, finish, and void an hour later for +30; the challenger's paid sack then pays 0. | Griefing an idle challenger. | Track `lastMove`; pay a forfeit only after the missing side has been idle for the window. |
| I-1 | The recap's ambush bits test `origin != slot`, so a re-plant onto a gift that already held 0 (usually your sure Krampus) is not flagged: about 37% of ambushes go unreported. | The recap under-reports. | Set the bit inside `_replant` from the elf's plan. |
| I-2 | A rival on a second address knows the hiding places it chose and crowns 76% vs 69% blind; those crowns count in the Hall. | The Hall can be padded. | Mark rival games where the challenger and rival share funding, or keep rival crowns out of the Hall. |

The mock's gas numbers run 2.4–4.2× below Sepolia receipts, so the mock gas test is a sanity check only; the real
numbers are the Sepolia receipts in the README (worst case `newGame` 10.56M, 63% of the per-transaction cap).

### Found by our own suite and design review (v4, v5)

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-05 | Info → **fixed in v4** | With an empty input proof, `FHE.fromExternal` accepts any handle the caller is already allowed on, including the public trivial `asEbool(true)` / `asEuint8(0)` that every guest is allowed on. A move could go "in the clear" (self-inflicted leak). | `playRound` reverts `EmptyProof` without a proof; so does `offerDuel`. Test: `DEFENCE (fixed in v4): a move can't go in the clear…` |
| F-03 | Low → **fixed in v4, completed in v6** | The paid-games cap was counted on the day a sack was *opened*: a player could bank finished games and open the best ones on later days. | v4 counted the day the sack was *filled*; v6 takes the slot itself at fill (M-1 above). Sybils (fresh burners) still get around a per-address cap; see limits. Test: `EXPLOIT (Low): the 10-paid-games cap is per address…` |
| D-01 | High in the duel design → **partly fixed in v5, completed in v6** | In a duel the challenger has seen what their own seat drew. A player who accepts their own duel from a second address knows part of the sack and could farm a big payout on the rival game. | v5 stopped paying the rival's own game; the independent review showed the reverse direction was still open (H-1). v6 pays a duelled sack, on either side, only through the dare prize. Test: `a duelled sack pays nothing at open on either side…` |
| D-02 | Medium → **fixed in v5** | Anyone could accept *any* unrevealed sack as a duel and then never play. `revealSack` reverts while a duel is open, so a stranger could lock someone's reveal and verify page forever. | Dares are opt-in (`offerDuel`, guest only; `acceptDuel` reverts `NotOffered` otherwise), and anyone can void a dare that is not judged an hour after the accept (`voidDuel`), which unlocks both reveals. Tests: `offer guards…`, `an abandoned duel can be voided after the window…` |
| G-01 | Game logic → **fixed in v5** | The elves' target was an argmax with ties to the guest. With everyone at 0 in round 1, the "leader" was the guest, so any elf bell in round 1 re-planted Krampus into the guest's next slot. | The target's ties now go to the later seat: the guest is targeted only when strictly ahead of every elf. Mirrored in the replay rules. Test: `elves target the guest only when the guest is strictly ahead…` |
| F-01 | Medium (off-chain) → **mitigated** | `/api/drip` paid any address with a flat 0.004 SepETH and an in-memory per-IP limit, so a bot could drain the faucet and stall new players. | The drip is sized to the current gas price (60M gas ×1.5, clamped to 0.0015–0.02), and there is a shared budget read from the chain: at most 30 drips per 100 blocks (the faucet's own nonce). Errors return JSON with a retry hint. |
| F-11 | Info → **fixed** | No anti-framing headers, while the burner key lives in `localStorage`. No XSS sink was found. | `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `nosniff`, a strict referrer policy. |
| F-05b | Client bug → **fixed** | If a round's receipt timed out after the transaction landed, the retry re-sent the previous round's handle. | On error the client re-reads `gameInfo`, and if the round advanced it moves on instead of retrying. |

### Corrected claim

v5's README said a duel tie "never leaks that the hauls were equal". That was wrong. Outcomes 1 and 3 both mean
"tie, decided by Krampus's coin" (`FHE.randEbool`), and they are public. Each player learns that the other's haul
equalled their own; since each knows their own haul, that tells them the other's. Spectators learn only that the two
were equal. The docs now say so.

## Attacks the contract defends against (tests in CI)

| # | Attack | Result | Test |
|---|---|---|---|
| 1 | Read the private `_games` mapping with `eth_getStorageAt` | only handles; none of them publicly decryptable before `revealSack` except the winner | `DEFENCE: raw storage only holds handles…` |
| 2 | User-decrypt the sack, the elves' hauls / thresholds / moves, or another guest's values | refused by the ACL, exactly as the README table says | `DEFENCE: the guest cannot user-decrypt…` |
| 3 | Read your own hiding places, rank or ambushes before the sack is open; read someone else's at any time before reveal | refused: the guest is allowed on them only at `openSack`; strangers never; public only after `revealSack` | `the recap is private: the guest reads trap, treat, rank and ambushes only after openSack; nobody else before reveal` |
| 4 | As a rival, read the hiding places the challenger sealed for you before playing; as a challenger, read the rival's haul | refused until the rival's own `openSack`; the rival's haul never | `the rival learns the challenger's hiding places only when their own sack is open; the challenger never sees the rival's haul` |
| 5 | Pass a sack slot, an elf threshold or an elf haul as your "move" so `FHE.allow(plan, guest)` hands it back | reverts (`EmptyProof`; with a real proof, the handle isn't in it) | `DEFENCE: empty-proof injection…` |
| 6 | Type confusion: an `euint8` handle as the `ebool` reach | reverts in the FHEVM executor | `DEFENCE: type confusion…` |
| 7 | Crown game B with game A's KMS proof | reverts: a proof is bound to its winner handle | `DEFENCE: a KMS proof is bound…` |
| 8 | Out-of-order calls: ghost game, crown before open, open twice (double payout), play after open, seat ≥ 4, a stranger's reveal | all revert; a second reveal is a no-op | `DEFENCE: out-of-order calls revert…` |
| 9 | Tell who stayed, or which bell plan, from the gas used | identical execution gas for reach/stay and every plan | `DEFENCE: no gas side channel…` |
| 10 | Overflow a haul or a payout | max haul 60 < 256 (an elf with four jackpots; the guest's is at most 46, since one of their gifts is a sure Krampus); 60 × 3 cUSDT fits `euint64` | `DEFENCE: hauls cannot wrap…` |
| 11 | Make a transaction too big for the chain | every function fits the EIP-7825 cap (16,777,216 gas), checked in the mock; on Sepolia, newGame is ~10.6M and a round ~9.4M | `DEFENCE: every transaction fits…` · `house places, dare and recap stay inside the gas cap…` |
| 12 | Forge a history the verify page accepts (fake jackpot, re-plant with no bell, forged elf threshold, missing values) | the replay rejects it; `checkLayout` also rejects hiding places that don't match the draws | `DEFENCE: the replay rejects forged histories…` |
| 13 | Raw calls the web client never sends (plans 0, 4, 200, 255; stay then reach; reach after Krampus) | contract and replay agree; replayed winner = crowned winner | `DEFENCE: contract and replay agree…` |
| 14 | Dare guards: accept your own sack, a second rival, duel a rival's game, duel a revealed sack, accept an un-offered sack, seal twice, seal without a proof, settle before judging, settle with a forged outcome, settle twice, void a judged dare | all revert | `Duel.ts` |
| 15 | Seal out-of-range or clashing hiding places | normalised: `& 3`, and a clash moves the jackpot one gift on | `dare values are normalised: 7 becomes 3, and a clash moves the jackpot one gift on` |

Reasoning-only checks (the mock can't show these):
- **No reentrancy surface.** `openSack` sets the status before its only external call; `settleDuel` and `voidDuel` set the dare state before theirs. ERC-7984 `confidentialTransfer` has no receiver hook. The token address is immutable.
- **No rollback of bad luck.** The contract never branches on an encrypted value and decrypts nothing inside a transaction, so a guest contract can't "revert if the draw was bad". Simulating with `eth_call` reveals nothing.
- **Unpredictable randomness.** `FHE.randEuint8(16)` / `(8)` and `FHE.randEbool()` (the tie coin) use power-of-two bounds (no modulo bias) and a fresh seed each call; values come from TFHE's oblivious PRF. The house hiding places reduce one `FHE.randEuint8()` mod 12: four of the 12 placements have 22/256, eight have 21/256.
- **An oblivious layout write.** `_hide` rewrites all four of the guest's slots with nested `FHE.select`s, whatever the layout, so the set of written slots is the same for every sack. Nobody, the guest included, is allowed on the base draws.
- **Shared handles in a dare.** The rival's game reuses the challenger's elf-gift, base-draw and threshold handles, which only the contract can use. Re-plants write new handles into the rival's own slots, so neither game can change the other's.
- **No admin keys.** No owner, withdraw, pause or upgrade. The deployer cannot take the treasury or change the rules.
- **No secrets in the repo.** `DRIP_PRIVATE_KEY` is server-only. CI uses `pull_request`, not `pull_request_target`, and has no secrets.

## Known, accepted limits (testnet)

- **Sybils and the cap.** Paid games are capped at 10 per address per day, and burners are free. On testnet the cap is a speed bump, not sybil resistance. A mainnet version would use stakes (README, roadmap).
- **The dare prize is not capped.** Every dare has a winner (a tie goes to the coin), and the 30 cUSDT prize is not counted against the daily cap. A sybil pair can play both sides of many dares and collect one prize per dare. That is the same order of farming as fresh burners, so we accept it on testnet; staked dares would remove it.
- **One reveal narrows down the other player.** After a dare, either player's `revealSack` publishes the elf gifts and thresholds both games share. With the other player's public crowned seat and the outcome, an observer can narrow down that player's moves and haul. The other player's own hiding places stay sealed unless they reveal too.
- **A tie is visible.** Outcomes 1 and 3 say the hauls were equal before the coin chose a winner (see "Corrected claim").
- **Proof reuse.** A proven ciphertext can be sent again in a later round of the same game. Only the guest's own privacy is affected (equal handles in calldata say "same move"), and the web client never does it.
- **Empty treasury.** An under-funded treasury would pay an encrypted 0 while `SackOpened` says `paid=true` (ERC-7984 does not revert, by design, so it can't leak). The treasury holds 1,000,000 test cUSDT; a game pays at most 46 × 3 = 138, a dare prize is 30.
- **Faucet.** A determined bot can still spend it within the shared budget; the cost is test ETH and slower onboarding for a while.
- **Relayer proxy.** `/api/relayer` forwards SDK calls to Zama's testnet relayer (pattern from the official SDK example); path traversal and SSRF are blocked by a fixed base URL and a per-segment character check.
- **The replay is only as good as its decryption source.** The replay alone accepts any self-consistent history (test: `EXPLOIT (Info): replay alone accepts any self-consistent history, so the verdict is only as good as the decryption source`). The browser replay is safe because the SDK checks the KMS signatures, but the RPC and the code come from the site. The terminal verifier (`scripts/verify.ts`) runs with your own RPC and needs no key.
- **Elf bells on a seat that stayed.** The elves read hauls, not stay flags (stays are hidden even from their logic), so an elf can waste its bell on a seat that already left the table. That is intended.
