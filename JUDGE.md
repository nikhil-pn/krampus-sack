# Krampus Sack for judges: the six criteria, one line each, with evidence

Live: https://krampus-sack.vercel.app · Contract v6 on Sepolia: [`0xA991EB979262100FE12F1D9f29A101c78212eA7b`](https://sepolia.etherscan.io/address/0xA991EB979262100FE12F1D9f29A101c78212eA7b) ([Sourcify](https://repo.sourcify.dev/11155111/0xA991EB979262100FE12F1D9f29A101c78212eA7b)) · Every transaction: [docs/PROOF.md](docs/PROOF.md)

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

## The fastest way to check it (5 minutes)

1. Open the site; a burner wallet and test gas are set up for you. Fill a sack and play it (4 rounds, one transaction each). Open it: the winner is crowned with a KMS proof, and your private recap shows where Krampus and the jackpot were hiding among your four gifts.
2. Fill another sack. Before round 1, pick where your friend's Krampus and jackpot hide and press **Seal the dare and copy link**. Open the link in a private window and accept. When both sacks are open, the dare is judged under FHE and settled on both screens. Or accept one of the lobby's open dares.
3. Open a revealed game on [`/verify/1`](https://krampus-sack.vercel.app/verify/1) for the replay and the story of the night, or run the terminal verifier with no key: `GAME=1 npx hardhat run scripts/verify.ts --network sepolia`.

## The criteria

| Criterion (official wording) | Our answer | Evidence |
|---|---|---|
| **Gameplay & UX**: fun and intuitive? Does encrypted state feel simple? | Your four gifts always hide a sure Krampus and a sure jackpot, and you can't see which, so the bell (aimed at an elf of your choice) and the moment you stay are real decisions. Elves gang up on whoever leads, computed on encrypted hauls. **Sealed dares:** a friend hides your Krampus and jackpot in their sack and you play it against the same elves. After the game: a private recap (where they hid, your place, which rounds an elf ambushed you) and the story of the night on the verify page. No wallet popups: a burner, a gas drip, and all 20 possible moves sealed in one shuffled proof, so each round is one click and one transaction. | [How to play](README.md#try-it) · the "Your eyes only" vs "What the chain sees" panels · [a dare](https://krampus-sack.vercel.app/duel/1) · [story of the night](https://krampus-sack.vercel.app/verify/1) · live Hall of crowns |
| **Confidentiality design**: what stays encrypted, does it matter? Would the game break if the state were public? | Yes, in eight concrete ways: a public sack shows Krampus; public hiding places tell you when to stay and when to reach; a public dare is solved; public elf hauls/thresholds make staying arithmetic; a public re-plant lets the target dodge; a visible rival haul is a solved duel; visible shared elf gifts hand the rival the board; visible stays and payouts expose strategy. The hiding places are drawn in FHE and written to all four of your gifts with `FHE.select`. Only the winning seat and the dare outcome are ever decrypted. | [Why it has to be encrypted](README.md#why-it-has-to-be-encrypted) · [ACL table](README.md#why-it-has-to-be-encrypted) · ACL tests in [`Attack.ts`](contracts/test/Attack.ts), [`Dare.ts`](contracts/test/Dare.ts) and [`Duel.ts`](contracts/test/Duel.ts) |
| **Fairness**: on-chain randomness, can players verify the outcome? | `FHE.randEuint8(16)` per gift and `(8)` per elf temperament (power-of-two bounds, no bias). The house hiding places use one 8-bit draw mod 12, so the 12 placements are 21/256 or 22/256 each, a stated 0.3-point bias. `FHE.randEbool` settles a dare tie. Dares are sealed before round 1 and paid slots are taken at fill, so nobody picks sacks after seeing them. Winner and dare outcome are decrypted with KMS proofs checked on-chain by `FHE.checkSignatures`, once. Any guest can publish the full history; it replays in the browser **and** in a terminal with your own RPC and no key, re-deriving every elf move and checking the hiding places (`checkLayout`). | [Fairness](README.md#fairness-and-how-to-check-it) · [docs/VERIFY.md](docs/VERIFY.md) · [`scripts/verify.ts`](contracts/scripts/verify.ts) · revealed games in [PROOF.md](docs/PROOF.md) |
| **Functionality**: works end to end on Sepolia? Can a full round be played and verified? | Solo games and dares played from the browser and from the CLI, crowned, settled and revealed on Sepolia v6: 12 games and 2 settled dares (one played from a browser) as of block 12340005 so far. | [docs/PROOF.md](docs/PROOF.md) (generated from contract events) · CLI logs in [`deployments-public/`](contracts/deployments-public/) |
| **Demo quality**: the 3-minute video | A real-person video: a live round with the bell, sealing a dare ("Krampus in her second gift, the jackpot in her fourth"), the private recap and the story of the night. | link in the [README](README.md) |
| **Code quality**: clean, well-tested, documented | One contract with no owner or admin keys; **56 tests in CI**: game rules, payouts, ACL, randomized contract-vs-replay games, 8 hiding-place and dare tests, 12 duel tests, a 15-test attack suite, and 6 tests that re-run an independent reviewer's v5 exploits against v6. One rules file is shared by the tests, the verify page and the CLI verifier; source verified on Sourcify. | [CI](https://github.com/nikhil-pn/krampus-sack/actions/workflows/ci.yml) · [`contracts/test/`](contracts/test/) · [docs/SECURITY.md](docs/SECURITY.md) |

## Form extras

| Requirement | Where |
|---|---|
| ERC-7984 confidential token | payouts and dare prizes are `confidentialTransfer`s of cUSDTMock; the payout is computed under FHE (×3 or ×1 selected from the encrypted winner) |
| Only the right players can decrypt the values relevant to them | the [ACL table](README.md#why-it-has-to-be-encrypted). Tests show: the guest can't read the sack or the elves; a stranger can't read the guest; duellists can't read each other's hauls; the hiding places and recap open to the guest only at `openSack`; a sealed dare opens to the rival only at their own `openSack` |
| Walks the player through the flow | one button per step, a waiting line that scrolls into view and says what is happening on-chain, and a transaction log with what was and wasn't revealed |
| Replayability | the hiding places change every sack, sealed dares against real players, open dares in the lobby, a Hall of crowns |
| A game that could not exist on a transparent chain | every row of the "would it break" table |
| Disclaimer in the app and the README | site footer and README |

## What we found when we attacked it

Our own attack suite and design review found five weaknesses, fixed in v4 and v5 (the self-duel one only partly). An
independent review of v5 then confirmed four exploits, and v6 fixes them, each re-run as a test in [`Fixes.ts`](contracts/test/Fixes.ts):
- a sybil rival who played first previewed the challenger's **paid** game (now a duelled sack pays only through the dare);
- after a void, one side's reveal handed the other perfect information (now that game is `tainted` and its crown doesn't count);
- the daily paid slot was spent at open, so a player could open only the best hauls (now it is taken at fill);
- a dare could be offered after the result was known, and a losing rival could simply never open (now a dare is sealed before round 1, and a void pays the side that opened).

Still open, by design on testnet: the dare prize has no cap, so a sybil pair can farm it, the same as farming with burners. Details: [docs/SECURITY.md](docs/SECURITY.md).
