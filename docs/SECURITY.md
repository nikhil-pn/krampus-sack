# Security: threat model, attack suite, known limits

**Not audited by a third party.** On 15 Dec 2026 we ran an attack suite against the contract, the replay rules and the
web app: code review plus 15 attack tests in the FHEVM mock ([`contracts/test/Attack.ts`](../contracts/test/Attack.ts)),
which now run in CI with the rest of the suite. Then a separate design review of the duel feature. This page lists what
was tried, what held, what was found and what was fixed.

**Bottom line:** no Critical or High finding in the contract. The confidentiality design held against everything we
tried. **Five** weaknesses were found and fixed (v4 and v5, below). The remaining limits are economic (sybils on testnet) or
off-chain (faucet availability) and are listed with the reasoning.

## Who the attacker is

The game is built against **the player** and **anyone reading the chain**. The elves are FHE code, not a party with
secrets of its own, and the house (the deployer) has no admin powers after deployment.

| Attacker | Wants to | Main defence |
|---|---|---|
| The player | see the sack, the elves' hauls or thresholds, or where Krampus went, to play perfectly | everything is `euint8` ciphertext; the ACL gives the guest only their own haul, bell, stay flag, slot events and a "which elf leads" whisper |
| A chain reader / spectator | read a player's strategy or winnings | moves are encrypted inputs; every seat looks like it reached, at identical gas; payouts are ERC-7984 transfers |
| A duel rival | learn the other player's haul, or the shared sack's gifts | each haul is readable only by its own player; draw handles are contract-only; reveals are locked until the duel settles |
| A sybil (one person, many addresses) | farm payouts or duel prizes | a rival's own game pays nothing; the duel prize is small; caps per address (testnet speed bump) |
| A griefer | lock someone's reveal, drain the faucet | duels are opt-in and can be voided after an hour; the faucet has per-address, per-IP and shared on-chain budgets |

## Findings and fixes

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-05 | Info → **fixed in v4** | With an empty input proof, `FHE.fromExternal` accepts any handle the caller is already allowed on, including the public trivial `asEbool(true)` / `asEuint8(0)` that every guest is allowed on. A move could go "in the clear" (self-inflicted leak). | `playRound` reverts `EmptyProof` without a proof. Test: `DEFENCE (fixed in v4): a move can't go in the clear…` |
| F-03 | Low → **partly fixed in v4** | The paid-games cap was counted on the day a sack was *opened*: a player could bank finished games and open the best ones on later days. | The cap now counts the day the sack was *filled*. Sybils (fresh burners) still get around a per-address cap; see limits. Test: `…banking a finished game until the next day no longer dodges the cap` |
| D-01 | High in the duel design → **fixed in v5** | In a duel the challenger has seen four of the shared sack's draws (their own seat's events). A player who accepts their own duel from a second address knows where the gifts are and could farm a big payout on the rival game. | A rival's own game pays nothing at `openSack`; the rival is paid only through the 15 cUSDT duel prize, which a self-duel wins anyway, so the leak is worth nothing. Test: `the rival's own sack pays nothing at open…` |
| D-02 | Medium → **fixed in v5** | Anyone could accept *any* unrevealed sack as a duel and then never play. `revealSack` reverts while a duel is open, so a stranger could lock someone's reveal and verify page forever. | Duels are opt-in (`offerDuel`, guest only; `acceptDuel` reverts `NotOffered` otherwise), and a duel that is not judged an hour after the accept can be voided by anyone (`voidDuel`): no prize, reveals unlocked. Tests: `offer guards…`, `an abandoned duel can be voided…` |
| G-01 | Game logic → **fixed in v5** | The elves' target was an argmax with ties to the guest. With everyone at 0 in round 1, the "leader" was the guest, so any elf bell in round 1 re-planted Krampus into the guest's next slot. | The target's ties now go to the later seat: the guest is targeted only when strictly ahead of every elf. Mirrored in the replay rules. Test: `elves target the guest only when the guest is strictly ahead…` |
| F-01 | Medium (off-chain) → **mitigated** | `/api/drip` paid any address with a flat 0.004 SepETH and an in-memory per-IP limit, so a bot could drain the faucet and stall new players. | The drip is sized to the current gas price (60M gas ×1.5, clamped to 0.0015–0.02), and there is a shared budget read from the chain: at most 30 drips per 100 blocks (the faucet's own nonce). Errors return JSON with a retry hint. |
| F-11 | Info → **fixed** | No anti-framing headers, while the burner key lives in `localStorage`. No XSS sink was found. | `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `nosniff`, a strict referrer policy. |
| F-05b | Client bug → **fixed** | If a round's receipt timed out after the transaction landed, the retry re-sent the previous round's handle. | On error the client re-reads `gameInfo`, and if the round advanced it moves on instead of retrying. |

## Attacks the contract defends against (tests in CI)

| # | Attack | Result | Test |
|---|---|---|---|
| 1 | Read the private `_games` mapping with `eth_getStorageAt` | only handles; none of them publicly decryptable before `revealSack` except the winner | `DEFENCE: raw storage only holds handles…` |
| 2 | User-decrypt the sack, the elves' hauls / thresholds / moves, or another guest's values | refused by the ACL, exactly as the README table says | `DEFENCE: the guest cannot user-decrypt…` |
| 3 | Pass a sack slot, an elf threshold or an elf haul as your "move" so `FHE.allow(plan, guest)` hands it back | reverts (`EmptyProof`; with a real proof, the handle isn't in it) | `DEFENCE: empty-proof injection…` |
| 4 | Type confusion: an `euint8` handle as the `ebool` reach | reverts in the FHEVM executor | `DEFENCE: type confusion…` |
| 5 | Crown game B with game A's KMS proof | reverts: a proof is bound to its winner handle | `DEFENCE: a KMS proof is bound…` |
| 6 | Out-of-order calls: ghost game, crown before open, open twice (double payout), play after open, seat ≥ 4, a stranger's reveal | all revert; a second reveal is a no-op | `DEFENCE: out-of-order calls revert…` |
| 7 | Tell who stayed, or which bell plan, from the gas used | identical execution gas for reach/stay and every plan | `DEFENCE: no gas side channel…` |
| 8 | Overflow a haul or a payout | max haul 60 < 256; max payout 180 cUSDT fits `euint64` | `DEFENCE: hauls cannot wrap…` |
| 9 | Make a transaction too big for the chain | every function fits the EIP-7825 cap (16,777,216 gas); largest on Sepolia is a round at ~9.4M | `DEFENCE: every transaction fits…` |
| 10 | Forge a history the verify page accepts (fake jackpot, re-plant with no bell, forged elf threshold, missing values) | the replay rejects it | `DEFENCE: the replay rejects forged histories…` |
| 11 | Raw calls the web client never sends (plans 0, 4, 200, 255; stay then reach; reach after Krampus) | contract and replay agree; replayed winner = crowned winner | `DEFENCE: contract and replay agree…` |
| 12 | Duel guards: accept your own sack, a second rival, duel a rival's game, duel a revealed sack, accept an un-offered sack, settle before judging, settle with a forged outcome, settle twice, void a judged duel | all revert | `Duel.ts` |

Reasoning-only checks (the mock can't show these):
- **No reentrancy surface.** `openSack` sets the status and the cap before its only external call. ERC-7984 `confidentialTransfer` has no receiver hook. The token address is immutable.
- **No rollback of bad luck.** The contract never branches on an encrypted value and decrypts nothing inside a transaction, so a guest contract can't "revert if the draw was bad". Simulating with `eth_call` reveals nothing.
- **Unpredictable randomness.** `FHE.randEuint8(16)` / `(8)` and `FHE.randEbool()` (the tie coin) use power-of-two bounds (no modulo bias) and a fresh seed each call; values come from TFHE's oblivious PRF.
- **No admin keys.** No owner, withdraw, pause or upgrade. The deployer cannot take the treasury or change the rules.
- **No secrets in the repo.** `DRIP_PRIVATE_KEY` is server-only. CI uses `pull_request`, not `pull_request_target`, and has no secrets.

## Known, accepted limits (testnet)

- **Sybils.** Paid games are capped at 10 per address per day, and burners are free. On testnet the cap is a speed bump, not sybil resistance. A mainnet version would use stakes (README, roadmap).
- **Self-duels.** One person on two addresses can play both sides of a duel. They can only win the 15 cUSDT prize this way, which equals farming base payouts with a burner.
- **Proof reuse.** A proven ciphertext can be sent again in a later round of the same game. Only the guest's own privacy is affected (equal handles in calldata say "same move"), and the web client never does it.
- **Empty treasury.** An under-funded treasury would pay an encrypted 0 while `SackOpened` says `paid=true` (ERC-7984 does not revert, by design, so it can't leak). The treasury holds 1,000,000 test cUSDT; the maximum per game is 180.
- **Faucet.** Spending it is still possible for a determined bot within the shared budget; the cost is test ETH and a slower onboarding for a while.
- **Relayer proxy.** `/api/relayer` forwards SDK calls to Zama's testnet relayer (pattern from the official SDK example); path traversal and SSRF are blocked by a fixed base URL and a per-segment character check.
- **Verify page trust.** The browser replay checks the KMS signatures through the SDK, but the RPC and the code come from the site. The terminal verifier (`scripts/verify.ts`) runs with your own RPC and needs no key.
- **Elf bells on a seat that stayed.** The elves read hauls, not stay flags (stays are hidden even from their logic), so an elf can waste its bell on a seat that already left the table. That is intended.
