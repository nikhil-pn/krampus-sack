# Submission form: pre-written answers

Form: https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming
Deadline: **14 Dec 2026 23:59 AoE = Tue 15 Dec 17:29 IST**.
⚠️ The form takes one submission per email and cannot be edited afterwards. Check every link before pressing Submit.

| Field | Answer |
|---|---|
| Project name | **Krampus Sack** (no "Zama" in the name; that is a form rule) |
| One-liner | A push-your-luck holiday gift game where the sack, the elves' moves and every haul stay encrypted on-chain. Only the winner is ever revealed. |
| GitHub (contracts + frontend) | https://github.com/nikhil-pn/krampus-sack |
| Live demo | https://krampus-sack.vercel.app (or https://krampus.exprmnts.fun once DNS is set) |
| Contract (Sepolia) | 0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6 |
| Video (3 min, real person) | ⏳ X post link (preferred) or YouTube |
| X thread / article | ⏳ link (draft in `docs/X-THREAD.md`) |
| Team | ⏳ owner fills in: name, email, wallet, GitHub `nikhil-pn`, role "builder" |
| Leaderboard opt-in | owner's choice |

## Description (paste)

Every on-chain mystery box is already open: anyone can read the contract storage. Krampus Sack is one that stays shut.

You and three elves take turns drawing from a sack of 16 wrapped gifts over 4 rounds:
- Each gift is an independent `FHE.randEuint8(16)` draw against published odds.
- Krampus hides in the sack, and his odds rise every round, from 2/16 to 5/16. Pull him and he takes your whole haul.
- Each round you send two encrypted inputs: reach or stay by the fire (stay banks your haul), and a bell plan. If you
  pull Krampus while holding your one bell, he is slipped back into the path of the elf you named. That write is an
  oblivious `FHE.select` over the next slots, so nobody can tell that a bell rang, let alone where.
- The three elves play by the same rules inside FHE, in the same transaction. Each has a hidden random stop threshold,
  so not even the deployer can see their hands.

When the sack is empty:
- an encrypted argmax finds the biggest haul;
- only the winning seat is made publicly decryptable, then crowned on-chain with `FHE.checkSignatures`;
- the guest's haul is paid as a confidential cUSDT transfer (ERC-7984).

Losing seats leak nothing.

Why it needs FHE: if the sack were public you would know where Krampus is. If the bell were public you would know
who is being targeted. If the hauls were public, the right moment to stop would be obvious.

Fairness:
- on-chain FHE randomness with power-of-two bounds (no modulo bias);
- a KMS-verified winner;
- an opt-in "reveal the sack" step. Its verify page public-decrypts every draw, move and bell plan and replays the
  game in the browser: all 16 events must match the chain.

UX:
- no wallet popups: a burner wallet with a gas drip, and a decrypt permit signed silently;
- all 20 possible moves of a game are encrypted in one proof, shuffled client-side, before play starts, so each round
  is a single transaction plus a ~5 s private decrypt;
- a "your eyes only" vs "what the chain sees" panel throughout.

Tested with 6 mock-mode tests (including randomized replay checks) and full games on Sepolia from both the CLI and the browser.

This project is not audited, endorsed or operated by Zama. Use at your own risk.

## Feedback on the Zama Protocol (optional box: worth filling in)

- **Onchain randomness:** `FHE.randEuint8(16)` with a power-of-two bound worked well for an unbiased 1-in-16 table.
  - A built-in helper for non-power-of-two ranges (rejection sampling, or a documented `randBounded` with known bias) would save every card-game builder from reinventing it.
  - So would a "shuffle k of n" primitive.
- **Latency:** on Sepolia an FHE transaction took 8–25 s and a decrypt 3–6 s. That is fine, but input encryption through the
  relayer took 8–25 s per proof, so we encrypt all 20 possible moves in one shuffled proof up front and reuse it.
  - It would help to document officially that a proof may be reused across transactions, and whether handle-index
    leakage matters.
  - A lower-latency input path would make real-time games much easier.
- **HCU:** a 4-seat round is ~150 ops, about 9.1M gas. The 5M depth cap was the real design constraint.
  - A per-function HCU report in the Hardhat plugin (we probed it by bisection) would save time.
- **SDK 3.9:** `ViemSigner` with no injected `ethereum` makes burner wallets trivial, which is great for games.
  - The `encrypt()` docs could mention batching many values in one proof.
- **ERC-7984:** a silent encrypted-0 transfer on insufficient balance is the right privacy call, but games need a pattern
  for "treasury ran dry" that does not leak. A documented example would help.
