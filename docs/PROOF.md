# On-chain proof

Generated from the contract's own events by [`contracts/scripts/proof.ts`](../contracts/scripts/proof.ts) at block 12339682 (2026-12-15 01:37 UTC). Re-run it with no key: `npx hardhat run scripts/proof.ts --network sepolia`.

- Contract v5: [`0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052`](https://sepolia.etherscan.io/address/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052), deployed in [this transaction](https://sepolia.etherscan.io/tx/0x1a920a5efb550b49775807056d646423a99857fb9340defb55af3722c5d6dc7e) (block 12339656); treasury funded with 1,000,000 test cUSDT in [this transaction](https://sepolia.etherscan.io/tx/0x86fc39da0298bbc0569ade67e406535437d42d131dba7d86f7915715f46515b5). Source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052).
- **3 games**, 0 crowned (guest 0 : elves 0), 0 revealed for public replay, **1 duels** (0 settled), 11 transactions that emitted game events.
- Hauls and payouts are not in this table: they are encrypted. Only the crowned seat, the duel outcome and (after a reveal) a game's full history are public.

## Games

| Game | Guest | Role | Fill | Rounds | Open (paid?) | Crown | Reveal → replay |
|---|---|---|---|---|---|---|---|
| #1 | `0xba4B…976D` | challenger (vs #2) | [fill](https://sepolia.etherscan.io/tx/0x29e744d45b1ed14bf3baf29d8ef0b8706ab183e4716e564065b653c96def4c8e) | [R1](https://sepolia.etherscan.io/tx/0xce7d8f1a4c6ea0888d6a4d505fbe0c36583b1b610a0873d14742ba0fd13d91d1) [R2](https://sepolia.etherscan.io/tx/0x8bbe0051de02642b4e7a53f9dfa5d4b5a77d3972d3c9e5fbcb6c06291d71d60b) | – | – | – |
| #2 | `0x18f9…5687` | rival (of #1) | [fill](https://sepolia.etherscan.io/tx/0x9e20d69793057686bb3bc13974c455becffb30d88c41a1173fa40863e36c3ea6) | [R1](https://sepolia.etherscan.io/tx/0x775105e10283c27cb4169b0aeb5b7f733e173e546357f07d550c0092b175c76f) [R2](https://sepolia.etherscan.io/tx/0x753b809de146076f2ad96687c7f7a781530cc670a260f4353fec97228fe8fcf4) | – | – | – |
| #3 | `0x69E0…62C5` | solo | [fill](https://sepolia.etherscan.io/tx/0xc3538e0f63d8c4f48fc94d260f16aeb07362e882a2810bd8bbbf85ee9c184771) | [R1](https://sepolia.etherscan.io/tx/0xac7c91c11cfd71a2f6e403530989975476653382cf4ee550423b596adc748d3e) [R2](https://sepolia.etherscan.io/tx/0x5af3d7300d84dcfaac6033391cf5d17418db643cf917b96c59d28741404c439c) | – | – | – |

## Duels

Both games of a duel use the same 16 draw handles and the same elf thresholds. The outcome is computed under FHE when the second sack opens (the judging happens inside that `openSack`), and settled with a KMS proof checked on-chain.

| Duel | Offer | Accept | Outcome (KMS-verified) | Settle | Page |
|---|---|---|---|---|---|
| #1 vs #2 | [offer](https://sepolia.etherscan.io/tx/0xe44540fbda6206139ae0f8fcd3d085688e358ec35b3c5862b6e08186e0dd64e8) | [accept](https://sepolia.etherscan.io/tx/0x9e20d69793057686bb3bc13974c455becffb30d88c41a1173fa40863e36c3ea6) | in play | – | [/duel/1](https://krampus-sack.vercel.app/duel/1) |

## Earlier versions

Each earlier contract is kept with its record in [`contracts/deployments-public/`](../contracts/deployments-public/), and the timed CLI logs of full games are next to it (`*-smoke-game-*.txt`, `*-duel-*.txt`).

| Version | Contract | Games |
|---|---|---|
| v1 | [`0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6`](https://sepolia.etherscan.io/address/0x534E170c7ACbe555492Cb5e1eB9CF334bA576Ae6) | 6 |
| v2 | [`0xB4b758bB8E3Fd7fA055fDbb8fcC218E092F07ADa`](https://sepolia.etherscan.io/address/0xB4b758bB8E3Fd7fA055fDbb8fcC218E092F07ADa) | 0 |
| v3 | [`0x3204575456Ec1bd0d6f8183632E9746B0B80F835`](https://sepolia.etherscan.io/address/0x3204575456Ec1bd0d6f8183632E9746B0B80F835) | 3 |
| v4 | [`0xd3cE04d0b3C0A301430A131E715bfa50c616D50c`](https://sepolia.etherscan.io/address/0xd3cE04d0b3C0A301430A131E715bfa50c616D50c) | 4 |
