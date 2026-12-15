# Krampus Sack for judges: the six criteria, one line each, with evidence

Live: https://krampus-sack.vercel.app · Contract v5 on Sepolia: [`0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052) ([Sourcify](https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052)) · Every transaction: [docs/PROOF.md](docs/PROOF.md)

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

## The fastest way to check it (5 minutes)

1. Open the site; a burner wallet and test gas are set up for you. Play a sack (4 rounds, one transaction each), open it, and watch the winner get crowned with a KMS proof.
2. Press **Offer and copy link**, open the link in a private window, and accept: the second player gets the *same sealed sack*. When both are open, the duel is judged under FHE and settled on both screens.
3. Open a revealed game on `/verify/<id>`, or run the terminal verifier with no key: `GAME=<id> npx hardhat run scripts/verify.ts --network sepolia`.

## The criteria

| Criterion (official wording) | Our answer | Evidence |
|---|---|---|
| **Gameplay & UX**: fun and intuitive? Does encrypted state feel simple? | Push-your-luck with a hidden bell you aim at an elf, and elves that gang up on whoever leads, computed on encrypted hauls. Play the FHE elves alone, or **duel a friend on the exact same sealed sack** (duplicate format: same luck, different choices). No wallet popups: a burner, a gas drip, and all 20 possible moves sealed in one shuffled proof, so each round is one click and one transaction. | [How to play](README.md#try-it) · the "Your eyes only" vs "What the chain sees" panels · [duel page](https://krampus-sack.vercel.app/duel/1) · live Hall of crowns |
| **Confidentiality design**: what stays encrypted, does it matter? Would the game break if the state were public? | Yes, in six concrete ways: a public sack shows Krampus; public elf hauls/thresholds make staying arithmetic; a public re-plant lets the target dodge; a visible duel rival's haul is a solved duel; a visible shared sack hands the rival every gift; visible stays and payouts expose strategy. Only the winning seat and the duel outcome are ever decrypted. | [Why it has to be encrypted](README.md#why-it-has-to-be-encrypted) · [ACL table](README.md#why-it-has-to-be-encrypted) · ACL tests in [`Attack.ts`](contracts/test/Attack.ts) and [`Duel.ts`](contracts/test/Duel.ts) |
| **Fairness**: on-chain randomness, can players verify the outcome? | `FHE.randEuint8(16)` per gift and `(8)` per elf temperament (power-of-two bounds, no bias), `FHE.randEbool` for a duel tie; published odds. Winner and duel outcome are decrypted with KMS proofs checked on-chain by `FHE.checkSignatures`, once. Any guest can publish the full history; it replays in the browser **and** in a terminal with your own RPC and no key, re-deriving every elf move. | [Fairness](README.md#fairness-and-how-to-check-it) · [docs/VERIFY.md](docs/VERIFY.md) · [`scripts/verify.ts`](contracts/scripts/verify.ts) · revealed games in [PROOF.md](docs/PROOF.md) |
| **Functionality**: works end to end on Sepolia? Can a full round be played and verified? | Solo games and duels played from the browser (two-player end-to-end test) and from the CLI, crowned, settled and revealed on Sepolia v5. | [docs/PROOF.md](docs/PROOF.md) (generated from contract events) · CLI logs in [`deployments-public/`](contracts/deployments-public/) |
| **Demo quality**: the 3-minute video | A real-person video: a live round, the private-vs-public panels, a duel, and the verify page. | link in the [README](README.md) |
| **Code quality**: clean, well-tested, documented | One contract with no owner or admin keys; **42 tests in CI** (game rules, payouts, ACL, randomized contract-vs-replay games, 12 duel tests, a 15-test attack suite); one rules file shared by the tests, the verify page and the CLI verifier; source verified on Sourcify. | [CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml) · [`contracts/test/`](contracts/test/) · [docs/SECURITY.md](docs/SECURITY.md) |

## Form extras

| Requirement | Where |
|---|---|
| ERC-7984 confidential token | payouts and duel prizes are `confidentialTransfer`s of cUSDTMock; the amount is computed under FHE (×3 or ×1 selected from the encrypted winner) |
| Only the right players can decrypt the values relevant to them | the [ACL table](README.md#why-it-has-to-be-encrypted); tests show the guest can't read the sack or the elves, a stranger can't read the guest, and duellists can't read each other |
| Walks the player through the flow | one button per step, a waiting line that says what is happening on-chain, and a transaction log with what was and wasn't revealed |
| Replayability | duels on the same sealed sack, a Hall of crowns, a fresh sack every game |
| A game that could not exist on a transparent chain | every row of the "would it break" table |
| Disclaimer in the app and the README | site footer and README |

## What we found when we attacked it

Five weaknesses were found by our own attack suite and design review, and all five are fixed: moves sent without a proof (v4), daily-cap banking (v4), self-duel payout farming (v5), duel griefing that locked a reveal (v5: opt-in duels and `voidDuel`), and elves aiming at a guest who was only tied at 0 (v5). Details: [docs/SECURITY.md](docs/SECURITY.md).
