# Submission form: pre-written answers

Form: https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming
Deadline: **14 Dec 2026 23:59 AoE = Tue 15 Dec 17:29 IST**.
Warning: the form takes one submission per email and cannot be edited afterwards. Check every link before pressing Submit.

| Field | Answer |
|---|---|
| Project name | **Krampus Sack** (no "Zama" in the name; that is a form rule) |
| One-liner | A push-your-luck holiday gift game where the sack, the elves' moves and every haul stay encrypted on-chain; your four gifts hide a sure Krampus and a jackpot nobody can see, and in a sealed dare you and a friend each choose where they hide in the other's sack. |
| GitHub (contracts + frontend) | https://github.com/nikhil-pn/krampus-sack |
| Live demo | https://krampus.exprmnts.fun (mirror: https://krampus-sack.vercel.app) |
| Contract (Sepolia) | 0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F (v7, source verified on Sourcify and Blockscout) |
| Video (3 min, real person) | <!-- TODO(main): X post link (preferred) or YouTube --> |
| X thread / article | <!-- TODO(main): X thread link (draft in docs/X-THREAD.md) --> |
| Team | 1. Nikhil P N, GitHub `nikhil-pn`, role "builder (contracts, frontend, testing)"; 2. Hina Hanan, GitHub `Hina-Hanan`, role "product and design (ideas, product direction, game and visual design, video)". Each member's email and wallet go in the form directly, not here. |
| Leaderboard opt-in | owner's choice |

## Description (paste)

Every on-chain mystery box is already open: anyone can read the contract storage. Krampus Sack is one that stays shut.

You and three elves take turns drawing from a sack of 16 wrapped gifts over 4 rounds:
- Each gift is an independent `FHE.randEuint8(16)` draw against published odds. Krampus's odds rise every round, from
  2/16 to 5/16. Pull him without your bell and he takes your whole haul.
- Hiding places: one of your four gifts is always a sure Krampus and another the jackpot (+15; an elf's bell can still drop Krampus on top of it). The house picks the
  pair inside FHE (one 8-bit draw mod 12, so each of the 12 placements has 21/256 or 22/256) and rewrites all four of
  your gifts with `FHE.select`, so storage shows nothing about which is which. Reach in every round and you will meet
  him, so the bell and the moment you stay are real decisions.
- Each round you send two encrypted inputs: reach or stay by the fire (stay banks your haul, +1 a round), and a bell
  plan. If you pull Krampus while holding your one bell, he is slipped into the path of the elf you named. That write
  is an oblivious `FHE.select` over the next slots, so nobody can tell that a bell rang, let alone where.
- The three elves play by the same rules inside FHE, in the same transaction. Each has a hidden random stop threshold,
  keeps reaching while it is behind the top haul, and they gang up on the leader: the contract takes an encrypted argmax
  of all hauls and the elves aim Krampus at the leader's next draw. A guest who is quietly ahead is the target and
  can't see it coming.

When the sack is empty:
- an encrypted argmax finds the biggest haul;
- only the winning seat is made publicly decryptable, then crowned on-chain with `FHE.checkSignatures`;
- the guest's haul is paid as a confidential cUSDT transfer (ERC-7984), tripled if the guest won; the ×3/×1 is selected
  under FHE from the encrypted winner; the multiplier is public once the winner is crowned, and the amount stays private
  because the haul does;
- the guest alone can decrypt a private recap: where Krampus and the jackpot were, their place at the table, and the
  rounds in which an elf's bell put Krampus into their gift (recorded by the re-plant itself).

Losing seats' hauls are never decrypted, unless the guest chooses to reveal the sack.

Symmetric sealed dares (human vs human): before round 1, the guest seals a dare by encrypting where Krampus and the
jackpot hide in a friend's sack. The guest's own sack then waits: the contract refuses to play it until someone accepts.
The friend accepts by sealing where Krampus and the jackpot hide in the guest's sack; the guest's four gifts are
rewritten obliviously from their draws with that layout. Both then play at the same time: the same 12 elf-gift
ciphertexts, the same other draws, the same three elves, each against the layout the other chose. Each player learns the
layout chosen for them only when their own sack is open, and neither can decrypt the other's haul. When both sacks are
open, the contract computes `FHE.gt`/`FHE.lt` on the two hauls and makes only the outcome publicly decryptable;
`settleDuel` checks the KMS proof and pays the winner 30 cUSDT (at most 5 prizes per address per day). Equal hauls go to
an `FHE.randEbool` coin; the outcome then says "tie", so each player learns that the other's haul equalled their own.
Both reveals are locked until the dare settles. An unaccepted dare can be cancelled, and the sack becomes a normal solo
game. An abandoned dare can be voided 6 hours after the accept: if exactly one side opened and the other had started
playing, the side that opened wins by forfeit; if the other side never played, the dare is called off. A lobby keeper
(a script) keeps up to three dares open so a visitor alone can usually play one.

Why it needs FHE (the adversary is the player and anyone reading the chain):
- if the sack were public you would know where Krampus is;
- if the hiding places were public, you would stay by the fire before your Krampus and reach for your jackpot;
- if a sealed dare layout were public, the player it targets would simply dodge it;
- if the hauls and elf thresholds were public, you would know when you are the elves' target and exactly when to stop;
- if the re-plant were public, the target would dodge;
- if a dare rival's haul were public, the dare would be solved: you would know exactly what to beat.

Fairness:
- on-chain FHE randomness, power-of-two bounds for gifts and elves, and a stated 0.3-point bias for the hiding places;
- dares are sealed and paid slots are taken before play, so nobody picks sacks after seeing how they went;
- in a dare each side faces a layout chosen by the other, so neither seat has the edge by construction;
- a KMS-verified winner and dare outcome;
- an opt-in "reveal the sack" step. Its verify page public-decrypts every draw, move and bell plan, the elves'
  thresholds, the final hauls and the hiding places. It replays the game in the browser, re-deriving every elf move:
  all 16 events, every elf plan, all 4 hauls and the hiding places must match the chain. It then tells the story of
  the night: who rang a bell, where Krampus went, what he did there. The same check runs from a terminal with your own
  RPC and no key (`scripts/verify.ts`).

UX:
- no wallet popups: a burner wallet with a gas drip, and a decrypt permit signed silently;
- all 20 possible moves of a game are encrypted in one proof, shuffled client-side, before play starts, so each round
  is a single transaction plus a ~5 s private decrypt;
- a "your eyes only" vs "what the chain sees" panel throughout.

Tested with 60 tests in CI, 44 of them attacks or guards: ACL and privacy, input-proof injection, out-of-order calls,
KMS proof binding, overflow, gas side channels, the per-transaction gas cap, replay forgery, economic exploits and dare
guards. Blind AI reviews of v5 and v6 confirmed nine findings in the duel, the daily cap and the recap; v6 and v7 fix
eight, each re-run as a test, and the ninth (one person playing both seats of a dare) is documented with its limit
(docs/SECURITY.md). Full solo games and dares were played on Sepolia from the CLI and the browser. Every transaction is
in docs/PROOF.md, generated from the contract's events.

This project is not audited, endorsed or operated by Zama. Use at your own risk.

## Feedback on the Zama Protocol (optional box: worth filling in)

- **Onchain randomness:** `FHE.randEuint8(16)` with a power-of-two bound worked well for an unbiased 1-in-16 table.
  - For the 12 hiding-place pairs we needed a non-power-of-two range and used `rem(randEuint8(), 12)`, accepting a 21/256
    vs 22/256 bias. A built-in helper for non-power-of-two ranges (rejection sampling, or a documented `randBounded` with
    known bias) would save every card-game builder from reinventing it.
  - So would a "shuffle k of n" primitive.
- **Latency:** on Sepolia an FHE transaction took 8–70 s depending on load and a decrypt 3–6 s. Input encryption through
  the relayer took 8–25 s per proof, so we encrypt all 20 possible moves in one shuffled proof up front and reuse it.
  - It would help to document officially that a proof may be reused across transactions, and whether handle-index
    leakage matters.
  - A lower-latency input path would make real-time games much easier.
- **HCU:** a 4-seat round is ~150 ops, about 10M gas on Sepolia (v7 receipts). The 5M depth cap was the limit we designed around; on v7 a round uses 2.01M of it (40%) and 9.37M of the 20M HCU limit (47%).
  - A per-function HCU report in the Hardhat plugin (we probed it by bisection) would save time.
- **SDK 3.9:** `ViemSigner` with no injected `ethereum` makes burner wallets trivial, which is great for games.
  - The `encrypt()` docs could mention batching many values in one proof.
- **ERC-7984:** a silent encrypted-0 transfer on insufficient balance is the right privacy call, but games need a pattern
  for "treasury ran dry" that does not leak. A documented example would help.
