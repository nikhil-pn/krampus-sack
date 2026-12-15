# AGENTS.md — krampus-sack

## This project: Krampus Sack

Krampus Sack is a push-your-luck gift game on Sepolia, built on the Zama Protocol (FHEVM). A guest and three elves draw
from a sack of 16 encrypted gifts over 4 rounds. The guest's four gifts always hide one sure Krampus and one
jackpot, placed inside FHE (an elf's bell can still drop Krampus on top of the jackpot). The elves decide inside FHE and aim Krampus at whoever leads. Only the winning seat is ever
decrypted, with a KMS proof checked on-chain, and payouts are confidential cUSDT (ERC-7984). In a sealed dare, two
players each hide Krampus and the jackpot in the other's copy of the same sack, and only who won (or a tie) is made public.

Read these first:

- [`README.md`](README.md): the game, the rules, the ACL table, the live deployment, the limits.
- [`contracts/contracts/KrampusSack.sol`](contracts/contracts/KrampusSack.sol): the whole game in one contract (no owner).
  Its header comment describes the design; keep it in step with the code.
- [`contracts/shared/replay.ts`](contracts/shared/replay.ts): the clear-text rules. The tests, the web verify page and
  the CLI verifier all import it. **A rule change in the contract needs the same change here in the same commit**, or the
  replay will call honest games unfair.
- [`docs/SECURITY.md`](docs/SECURITY.md): the threat model, the 44 attack and guard tests, every review finding and its fix.
- [`JUDGE.md`](JUDGE.md) and [`docs/PROOF.md`](docs/PROOF.md): what is deployed and the evidence.

**Do not change `KrampusSack.sol` without redeploying.** The live contract is v7,
`0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F` (block 12340966), recorded in
[`contracts/deployments-public/sepolia.json`](contracts/deployments-public/sepolia.json), and its source is verified on
Sourcify and Blockscout against the current file. A comment-only edit leaves the bytecode unchanged (the metadata hash
is not included, `bytecodeHash: "none"`), but any code edit means: deploy a new version, fund its treasury, verify it, move the old record to `sepolia-v<N>.json`, point the web app
at the new address, re-run the CLI games and regenerate `docs/PROOF.md`. Never edit a `deployments-public/*.json` by hand.

## Where things are

| What | File | Command (from `contracts/` unless noted) |
|---|---|---|
| The game contract | `contracts/KrampusSack.sol` | `npx hardhat compile` |
| Rules replay + `checkLayout` | `shared/replay.ts` | used by the tests |
| Game rules, payouts, ACL, replays | `test/KrampusSack.ts` | `npx hardhat test test/KrampusSack.ts` |
| Hiding places, dares both ways, recap | `test/Dare.ts` | `npx hardhat test test/Dare.ts` |
| Dares: head-to-head, tie coin, void, guards | `test/Duel.ts` | `npx hardhat test test/Duel.ts` |
| Attack suite | `test/Attack.ts` | `npx hardhat test test/Attack.ts` |
| Every reviewer exploit, re-run | `test/Fixes.ts` | `npx hardhat test test/Fixes.ts` |
| Deploy + fund the treasury | `scripts/deploy.ts` | `DEPLOYER_PRIVATE_KEY=… npx hardhat run scripts/deploy.ts --network sepolia` |
| Full solo games on Sepolia (or open dares with `OFFER=1`) | `scripts/smoke.ts` | `DEPLOYER_PRIVATE_KEY=… GAMES=3 npx hardhat run scripts/smoke.ts --network sepolia` |
| A full dare between two wallets | `scripts/duel.ts` | `DEPLOYER_PRIVATE_KEY=… RIVAL_PRIVATE_KEY=… DARE=2,4 BACK=1,3 npx hardhat run scripts/duel.ts --network sepolia` |
| The lobby keeper (keeps up to 3 dares open) | `scripts/keeper.ts` | `KEEPER_PRIVATE_KEY=… npx hardhat run scripts/keeper.ts --network sepolia` |
| Verify a revealed game, no key | `scripts/verify.ts` | `GAME=<id> npx hardhat run scripts/verify.ts --network sepolia` |
| Rebuild `docs/PROOF.md` from events, no key | `scripts/proof.ts` | `npx hardhat run scripts/proof.ts --network sepolia` |
| Web app (Next.js 16, `@zama-fhe/sdk` 3.9.2, viem) | `web/` | (from `web/`) `npm run dev` → http://localhost:3460 |
| Gas faucet for burners | `web/src/app/api/drip` | server env `DRIP_PRIVATE_KEY` |
| Relayer proxy | `web/src/app/api/relayer` | fixed base URL, per-segment check |
| CI | `.github/workflows/ci.yml` | contract tests + web build, on push to `main` and on pull requests |

Network calls read `SEPOLIA_RPC_URL` (a public node is the default). The web app reads `NEXT_PUBLIC_SACK_ADDRESS`,
`NEXT_PUBLIC_SACK_DEPLOY_BLOCK`, `NEXT_PUBLIC_SEPOLIA_RPC_URL` and, on the server only, `DRIP_PRIVATE_KEY`. Never commit
a key; `.env` files are ignored. The keeper's and the CLI wallets' keys live outside the repository.

## How to run the tests

```bash
cd contracts && npm ci
npx hardhat test          # 60 tests in the FHEVM mock, no network
```

The mock's gas numbers run 2.4–4.2× below Sepolia receipts, so the gas tests are a sanity check; the real numbers are
the receipts in the CLI logs (`deployments-public/sepolia-*.txt`). Every function must stay under the EIP-7825
per-transaction cap of 16,777,216 gas on Sepolia; a new FHE operation in `playRound` or `acceptDuel` can break that.

## Conventions

- **The adversary is the player.** Before adding a value, decide who may decrypt it and when, update the ACL table in
  the README, and add a test that a stranger (and the guest, where relevant) is refused.
- **Never branch on an encrypted value.** Use `FHE.select`, and write every candidate slot (the oblivious write), so the
  set of written slots and the gas say nothing.
- **Every move needs an input proof.** `FHE.fromExternal` with an empty proof accepts any handle the caller is allowed
  on; `playRound`, `offerDuel` and `acceptDuel` revert `EmptyProof`.
- **One concern per commit**, with explicit paths (`git add <paths>`, never `git add -A`). A fix found by a review gets a
  test in `test/Fixes.ts` named after the finding.
- **Docs say what the chain says.** Re-read addresses, counts and test totals from the chain or the test run before
  publishing them; regenerate `docs/PROOF.md` with `scripts/proof.ts` rather than editing it. No template placeholders in
  committed docs.
- **Plain words** in the UI and docs: short sentences, no hype. Don't put "Zama" in the project's name ("built on the
  Zama Protocol" is fine). Keep the line "This project is not audited, endorsed or operated by Zama. Use at your own risk."
