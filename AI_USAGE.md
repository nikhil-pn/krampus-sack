# How AI built Krampus Sack

Krampus Sack was built by Nikhil P N ([@nikhil-pn](https://github.com/nikhil-pn)) working with an AI coding agent,
[Claude Code](https://claude.com/claude-code) (Anthropic), running in a terminal on our own Linux machine and driven from
a phone.

- **Written by the agent:** the contract, the clear-text replay rules, the 60 tests, the Sepolia scripts (deploy, solo
  games, dares, the lobby keeper, the verifier, the proof generator), the web app and the docs in this repository,
  during the event's build window (first commit 11 Dec 2026).
- **Done by the human:** choosing the hackathon; deciding to let the idea be picked by independent judge agents and
  accepting their pick; the calls on what to build next after each review (dares, hiding places, symmetric dares, a
  lobby keeper); trying each version in a browser; and every step only a person can do: recording the video with his
  own face and voice, posting on X, and submitting the entry.
- **Commits:** made by the agent in small, one-concern steps, under the owner's git name, each with a `Co-Authored-By`
  line.
- **Copied, not written:** the project started from Zama's [FHEVM Hardhat template](https://github.com/zama-ai/fhevm-hardhat-template);
  the token interface and confidential-contract library are OpenZeppelin's
  [Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts); the web relayer proxy
  follows the pattern of the official `@zama-fhe/sdk` example.

Nothing in Krampus Sack calls a model at run time. The contract, the elves (FHE code inside the contract), the replay,
the web app and the lobby keeper (a fixed policy: reach until it has found its jackpot and met its Krampus, ring the bell
at the leading elf) are deterministic code.

## How the idea was picked
The owner ran two idea-picking methods before any code. First, research: the official rules and judging criteria, the
organiser's past bounties, other entries, the FHEVM docs and game design, and a pilot on Sepolia that measured what one
transaction can hold (a 4-seat round, about 150 FHE operations, fits) and how slow input encryption is (8–25 s per
proof). That produced 11 ideas. Second, a blind panel of five judge agents (an FHE engineer, a game designer, a veteran
judge, build feasibility and a demo producer) scored them. The owner delegated the pick to the panel. A merged design,
"Krampus Sack" (a push-your-luck sack with a secret re-plant), won round 2 against the two round-1 leaders, and the
judges' objections became rules before the contract was written: Krampus's odds rise each round, a stay bonus, an elf
whisper, a bell aimed at an elf, a winner-only reveal, and an opt-in replay.

## How the agent worked
The owner asks in plain words, often voice-typed. The agent reads the FHEVM and SDK docs before using a piece, writes the
contract and its clear-text replay together (the tests check that the two agree on random games), proves each version
on Sepolia with a timed CLI game, and screenshots the app at desktop and phone width.

After each version, a fresh panel of review agents that had not seen our notes scored the entry against the official
criteria: a game designer who played it live in a browser, a strict rubric judge who checked every claim in the docs
against the code and the chain, and an FHE engineer who wrote exploit tests and a clear-text simulation of the rules.
Their findings decided the next version. That loop ran after the early versions, on v5 and on v6, and v7 came
out of it.

On the last day several coding agents worked in parallel on separate files: one on the web app, one on the contract
scripts and the Sepolia runs, one on these docs, each owning its own files. The main session coordinated them and ran the tests and the Sepolia
runs.

## How each part was checked
| Part | How it was checked | Where |
|---|---|---|
| Game rules | 16 tests: a full game, stays, payouts, the paid cap, ACL, and randomized games where the contract and the clear-text replay must agree on every event and haul | `contracts/test/KrampusSack.ts` |
| Hiding places, dares, recap | 9 tests on the hiding places and both directions of a sealed dare (including that each player meets the layout the other sealed and both replay as fair); 12 duel tests, including a check of the encrypted comparison against the clear one over random dares | `contracts/test/Dare.ts`, `contracts/test/Duel.ts` |
| Attacks | 15 attack tests written by the agent; 8 tests that re-run the exploits the independent reviews confirmed and assert that they no longer pay (the v6 review's layout and recap findings are tested in `Dare.ts`) | `contracts/test/Attack.ts`, `contracts/test/Fixes.ts`, [SECURITY.md](docs/SECURITY.md) |
| Game balance | a 100,000-game clear-text simulation for the v7 elf rule (a careful guest's win rate against the elves fell from about 69% to about 57%); the reviewer's own simulation matched `replay()` on 3,000 games | (scripts outside the repo) |
| On chain | full solo games and dares on every version, logged with each transaction and its gas; PROOF.md regenerated from the contract's events | `contracts/deployments-public/`, [PROOF.md](docs/PROOF.md) |
| Source | the deployed bytecode checked against the source on Sourcify (match) and Blockscout | links in the [README](README.md#live-on-sepolia) |
| App | headless Chrome at desktop and phone width after each change; a blind live-play review that played solo games and a dare in two browser contexts | `docs/images/` |
| Docs | a blind rubric judge read every claim against the code and the chain and listed the false ones (below) | [JUDGE.md](JUDGE.md) |
| Every push | CI: the contract tests and the web build | `.github/workflows/ci.yml` |

## Where the agent was wrong (and what caught it)
| Mistake | Caught by | Fix |
|---|---|---|
| With an empty input proof, `FHE.fromExternal` accepts any handle the caller may use, so a move could be sent as the public `true` handle (in the clear) | the agent's own attack suite | `playRound` requires a proof (v4); test `DEFENCE (fixed in v4)…` |
| The paid-games cap was counted on the day a sack was opened, so finished games could be banked | the agent's own attack suite | counted by fill day (v4), then the slot itself taken at fill (v6) |
| The elves' target broke ties toward the guest, so in round 1 (everyone at 0) any elf bell re-planted Krampus into the guest's next gift | the agent's design review | ties go to the later seat (v5), mirrored in the replay |
| Anyone could accept any sack as a duel and never play, locking its reveal forever | the agent's design review | dares became opt-in, with a void after a window (v5) |
| The v5 duel let a sybil rival who played first preview the challenger's paid game; a reveal after a void handed the other side perfect information; the paid slot was spent at open; a dare could be offered after the result was known | a blind FHE-engineer review of v5, with exploit tests | v6 fixes, each re-run in `Fixes.ts` |
| v5's README said a dare tie "never leaks that the hauls were equal"; the outcome codes say it was a tie | a blind rubric judge | wording corrected |
| PROOF.md was left stale: the v5 record ("3 games, 0 crowned") was presented as v6 evidence | blind rubric judges, on v5 and again on v6 | regenerated from events with `scripts/proof.ts` as a release step |
| Unfilled template placeholders for the game and dare counts were left in the README and JUDGE.md | a blind rubric judge on v6 | real counts from PROOF.md; the docs now avoid any number they can't state |
| "Your payout amount is never in the clear", while the ×3/×1 multiplier is public once the winner is crowned | a blind rubric judge on v6 | copy now says the amount stays private because the haul does |
| PROOF.md, a screenshot caption and UI copy still said both dare games share "all 16 draws"; since v6 they share 12 elf gifts and the base draws | a blind rubric judge on v6 | wording corrected |
| A commit message said "Sourcify full match"; Sourcify returns `match` (partial), and with `bytecodeHash: "none"` an exact match is impossible | a blind rubric judge on v6 | the docs say "verified on Sourcify (match)" |
| The dare picker defaulted to Krampus 3 / jackpot 1; the team's own lobby dare used those defaults, and the playtester guessed them and won | a blind live-play review on v6 | random defaults in the picker |
| The v6 elves were soft (the playtester won 2 of 2; a careful guest won about 69% of games) | a blind live-play review on v6, then a simulation | v7 elves keep reaching while behind (about 57%) |
| v6 dare economics: a solo-opened sack could be accepted and voided for a forfeit prize (M-1); one layout made dares about 60/40 (M-2); a stranger could collect a forfeit from an idle challenger (L-1); the recap missed about 37% of ambushes (I-1) | a blind FHE-engineer review of v6, with exploit tests and a simulation | v7: symmetric dares, the waiting challenger and `cancelDuel`, no forfeit when the other side never played, a daily prize cap, ambush bits set by the re-plant; each with a test |

## What the agent did not do
It did not appear in or voice the video, post on X, or submit the entry. It did not solve a human check or type
passwords or codes. Every key it used is a throwaway Sepolia key kept outside the repository, holding only test ETH and
test tokens.
