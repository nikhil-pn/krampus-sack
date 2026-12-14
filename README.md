# Krampus Sack

**A push-your-luck holiday gift game in which the sack, the elves' choices and every haul stay encrypted on-chain.**
It is built on FHEVM, runs on Sepolia, and pays prizes in confidential cUSDT (ERC-7984).

**Play:** https://krampus-sack.vercel.app — you need no wallet; a burner and test gas are set up for you.
**Contract:** [`0x3204575456Ec1bd0d6f8183632E9746B0B80F835`](https://sepolia.etherscan.io/address/0x3204575456Ec1bd0d6f8183632E9746B0B80F835) (Sepolia, v3) · source verified on [Sourcify](https://repo.sourcify.dev/11155111/0x3204575456Ec1bd0d6f8183632E9746B0B80F835) (exact match)
**Verify a game:** https://krampus-sack.vercel.app/verify/2

> **This project is not audited, endorsed or operated by Zama. Use at your own risk.**
> It is a hackathon entry on testnet only, and the prizes are test tokens with no value.

## For judges: 3 steps (about 4 minutes)

1. Open https://krampus-sack.vercel.app and wait for "Your 20 moves are sealed and ready" (about 30 s, once). Then click **Fill a new sack**.
2. Play 4 rounds: Reach or Stay, and pick an elf for your bell. Each round is one transaction plus a private decrypt.
   Then click **Open the sack**: the winner is crowned on-chain with a KMS proof, and your cUSDT stocking is decrypted for you only.
3. Click **Reveal and verify this sack**. The verify page decrypts the full history and replays it: "Fair: replay matches the chain".
   A finished example is at [/verify/2](https://krampus-sack.vercel.app/verify/2).

---

## The game in 20 seconds

Every on-chain mystery box is already open: anyone can read the contract storage. This sack isn't.

- The sack holds **16 wrapped gifts**. Each one is an independent on-chain random draw, `FHE.randEuint8(16)`, made against published odds.
- You play **4 rounds against 3 elves**: Holly, Tinsel and Grub. Every round each seat takes one gift, in seat order.
- Each round you choose **Reach** (take a gift) or **Stay by the fire**. Staying banks your haul, earns +1 per round, and is permanent.
- **Krampus** hides in the sack, and his odds rise from 2/16 in round 1 to 5/16 in round 4.
  - If you pull him without a bell, he takes your whole haul.
  - Everyone starts with **one bell**. If you pull Krampus while holding it, he goes back into the sack, into the path of the elf you named.
- **The elves gang up on the leader.** After your draw each round, the contract takes an encrypted argmax of all four hauls,
  and every elf that rings its bell aims Krampus at the leader's next draw. If you are quietly ahead, that means you,
  and you can't see it coming: you never see the elves' hauls.
- When the sack is empty, the contract finds the biggest haul under encryption and reveals **only the winning seat**.
  Your haul is paid to you as **confidential cUSDT, tripled if you won**. The ×3 or ×1 is picked under FHE from the
  encrypted winner, so the amount is never in the clear.

Gift values are: coal 0, small gift +2, big gift +5, jackpot +15.

## Why it has to be encrypted

The judging question is "would the game break if this were public?". The adversary here is **the player** (and anyone
reading the chain), not the elves: the elves are FHE code, so hiding things from them is not the point. Hiding things
from *you* is:

| If this were public… | …the game breaks | How it stays private |
|---|---|---|
| the sack | you read storage, see where Krampus is, and only reach when it is safe | 16 `euint8` ciphertexts from `FHE.randEuint8`; the contract computes on them blind |
| the elves' hauls and stop thresholds | you would know exactly when the elves stop, who leads, and when you are the elves' Krampus target, so the stay decision becomes arithmetic | hauls are `euint8`; each elf stops at its own hidden random threshold (`FHE.lt(haul, threshold)`); the leader is an encrypted argmax; you get only a private "which elf leads" whisper |
| where a re-planted Krampus went | the targeted seat simply stays and dodges him | an **oblivious write**: every candidate slot is rewritten with `FHE.select`, and only the chosen one becomes Krampus. Nobody can tell whether a bell rang, or where |
| your stays and your payout | spectators read your strategy and your winnings | reach/stay is an encrypted input (every seat *looks* like it reached); the payout multiplier (×3 win / ×1 loss) is chosen under FHE and paid as an ERC-7984 transfer |

Losing leaks nothing. Only the winning seat is made publicly decryptable. Your own haul, your bell and your draws can be
decrypted by your key alone, through the ACL (`FHE.allow(h, guest)`).

## Fairness, and how to check it

- **Randomness:** gifts and elf temperaments come from on-chain `FHE.randEuint8` with power-of-two bounds (16, 8, 4), so there is no modulo bias.
  The odds are published in the contract constants and on the site.
- **Winner:** `openSack` computes an encrypted argmax and calls `FHE.makePubliclyDecryptable` on it.
  Anyone can then fetch the KMS proof and call `crown`, which verifies it on-chain with `FHE.checkSignatures`.
  `crown` runs once per game, as replay protection.
- **Full replay (opt-in):** after a game, the guest can call `revealSack`. It makes every original draw, every slot's event,
  every bell plan, **the elves' hidden thresholds and all four final hauls** publicly decryptable. The verify page decrypts
  them through the public relayer and replays the game in the browser using the same rules (`contracts/shared/replay.ts`):
  - every elf reach/stay is **re-derived** from its threshold (not read from the events it is checking),
  - every elf bell plan must follow the aim-at-the-leader rule,
  - every recorded event must match, the replayed hauls must equal the contract's hauls,
  - and the replayed winner must equal the crowned one.
- **No house peeking:** the elves are not an off-chain bot. Their moves are computed inside FHE in the same transaction, so even the deployer cannot see their hands.

## How it is built

```
contracts/   Hardhat, @fhevm/solidity 0.11.1, OpenZeppelin confidential-contracts 0.5.3
  contracts/KrampusSack.sol      the game
  contracts/mocks/…              ERC-7984 test token (local tests only)
  shared/replay.ts               clear-text rules replay (tests + verify page)
  test/KrampusSack.ts            mock-mode tests (14)
  scripts/deploy.ts              deploy + fund the cUSDT prize treasury
  scripts/smoke.ts               full game on Sepolia with a timed proof log
web/         Next.js 16 + @zama-fhe/sdk 3.9.2 + viem
  src/lib/game.ts                the move-bundle trick, txs, decrypts
  src/app/api/drip               tiny Sepolia gas faucet for burners
  src/app/api/relayer            relayer proxy (from the official SDK example)
```

### One transaction per round

`playRound(id, reach, plan, proof)` resolves the guest **and all three elves** inside one transaction. For each seat it does:
- reach/stay,
- the Krampus check against the round's threshold,
- bell logic,
- the gift tier and value select chain,
- the haul update,
- the oblivious re-plant into up to 3 slots ahead.

Between the guest and the elves it computes the encrypted leader, and each elf's bell plan is derived from it under FHE
(`d = (leader + 4 − seat) mod 4`). It then computes the elf whisper. That is roughly 150 FHE operations, and it stays under the
per-transaction HCU limits (20M total, 5M depth). It measures ~9.1M gas on Sepolia (the FHE work is HCU, not gas), at
about 0.002 gwei. A full game takes 7 transactions: fill, 4 rounds, open, crown.

### The move bundle: encrypt once, play four rounds

Encrypting an input through the relayer takes 8–25 s, which is too slow to do on every click. So before the game starts,
the browser encrypts **all 20 possible moves** in one proof: for each round, {reach, stay} and bell plans {1, 2, 3}.
- The 20 values are **shuffled with `crypto.getRandomValues`**, so the position of a handle in the proof says nothing about its value.
- Each handle is used at most once.
- The proof is bound to (contract, player). The contract checks the handles with `FHE.fromExternal(handle, proof)` every round.

The result: after the bundle is sealed in the background, a round costs **one transaction plus one ~5 s decrypt**.
This was verified on Sepolia (`web/scripts/probe-game.mjs`).

### Who can decrypt what (ACL)

| Value | Contract | Guest | Public |
|---|---|---|---|
| sack slots, original draws | ✓ | – | only after the guest's `revealSack` |
| guest haul, bell, stay flag, own slot events | ✓ | ✓ | only after `revealSack` (events) |
| elf hauls, thresholds, elf moves | ✓ | – | only after `revealSack` (events, plans, thresholds, final hauls) |
| elf whisper (which elf leads) | ✓ | ✓ | – |
| winning seat | ✓ | – | ✓ after `openSack` |
| payout amount (cUSDT, ×3 if won) | token | ✓ | – |

### UX

- **No wallet popups.** A burner key lives in the browser, and `/api/drip` sends it 0.004 SepETH when it runs low; a game costs ~0.0001.
  The SDK decrypt permit (EIP-712) is signed silently by the burner and cached.
- The side panel shows **"Your eyes only"** next to **"What the chain sees"**: the same values as you see them and as ciphertext handles.
- Every transaction is listed with an explorer link and a one-line note on what was and was not revealed.

## Proof: a full game on Sepolia

Game #2 on the v3 contract was played by `scripts/smoke.ts` (log in `contracts/deployments-public/sepolia-smoke-game-2.txt`):

| step | tx | gas |
|---|---|---|
| newGame (16 FHE draws + 3 elf thresholds) | [0xb4053341…](https://sepolia.etherscan.io/tx/0xb405334174b68ae301d8b1a5a7784b1e2fceafa4c381ede3be108abe00007edd) | 8.33M |
| round 1 (guest + 3 elves, leader argmax, whisper) | [0xcc58b3f9…](https://sepolia.etherscan.io/tx/0xcc58b3f90d2c26db7ab21d210ebb1426a581b44ee965ead727d386e0f1b40180) | 9.44M |
| round 2 | [0x5623e925…](https://sepolia.etherscan.io/tx/0x5623e9259389cb7acbd9a90526eac1cfa925367e6ce422a4ea37cd30cdc28353) | 9.36M |
| round 3 | [0xcbd5209a…](https://sepolia.etherscan.io/tx/0xcbd5209aeb652c0a3fe68aa05350e049d576f18c46a2910f5a8d2ed56bd9689f) | 9.36M |
| round 4 (stayed) | [0xa0cf2ebd…](https://sepolia.etherscan.io/tx/0xa0cf2ebddeed15bb6a63454c4c0ff9d32cd0fee954757ff3d3fb2179003bcd95) | 8.28M |
| openSack (argmax + ×3/×1 confidential payout) | [0x77410fb5…](https://sepolia.etherscan.io/tx/0x77410fb5da4bdcec256b1d2667a89f2b572618b94c579ccd7e98627dccb70358) | 1.90M |
| crown (`FHE.checkSignatures`) | [0x1e4a8219…](https://sepolia.etherscan.io/tx/0x1e4a8219fc093ee80100452b5975532065778a26beb54e63cdc5b1deff311a40) | 0.37M |
| revealSack (history + thresholds + hauls) | [0x59384672…](https://sepolia.etherscan.io/tx/0x59384672da43c0000f850b38f67c26850c9386387ae528ed8443e2f5a17816a4) | 6.65M |

Result: final hauls 8 / 18 / 7 / 9, so Holly (seat 1) won and the guest was paid 8 cUSDT (a loss pays ×1).
Elf thresholds were 7 / 10 / 6. The replay matched every event, every elf plan and all four hauls (`ok=true`).
Earlier versions (v1, v2) and their games are recorded in `contracts/deployments-public/`.

Measured latency on Sepolia (Dec 2026):
- one FHE transaction: 8–25 s;
- user decrypt: ~3–6 s;
- public decrypt: ~3 s;
- the one-off 20-value encryption: ~20–40 s, done in the background.

## Run it

```bash
# contracts (mock mode, no network)
cd contracts && npm install && npx hardhat test

# deploy your own (Sepolia) and play a full game from the CLI
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/deploy.ts --network sepolia
DEPLOYER_PRIVATE_KEY=0x… npx hardhat run scripts/smoke.ts  --network sepolia

# web
cd web && npm install
DRIP_PRIVATE_KEY=0x… NEXT_PUBLIC_SACK_ADDRESS=0x… npm run dev   # http://localhost:3460
```

## Honest notes

- The other three seats are elves (on-chain FHE bots), not people.
  They have hidden temperaments: each stops at a random encrypted threshold of 6–13. They all aim Krampus at the current leader.
- `revealSack` is opt-in and also publishes the guest's bell plans and final haul for that game. If it is never called, only the winning seat is public.
- Payouts come from a treasury of test cUSDT held by the contract. They are capped at 10 paid games per address per day.
  If the treasury ran dry, ERC-7984 would transfer an encrypted 0 rather than revert. The treasury was funded with 1,000,000 test cUSDT.
- The burner key sits in `localStorage`; treat it as a testnet toy wallet.

## Judging criteria map

| Criterion | Where |
|---|---|
| Gameplay & UX | 4-round push-your-luck with a targeted bell, rising Krampus odds, one tx per round, no wallet popups, private reveal animations |
| Confidentiality design | sack, stays, re-plants, hauls and elf moves all encrypted; oblivious re-plant; winner-only reveal; ACL table above |
| Fairness | on-chain `FHE.randEuint8`, published odds, KMS-verified crown, opt-in full replay with a [verify page](https://krampus-sack.vercel.app/verify/2) |
| Functionality | live on Sepolia; full games played from the CLI and the browser (proof table above) |
| Code quality | 14 mock tests: pure replay tamper checks, win/loss payouts, daily cap, ACL/privacy, randomized replays with elf re-derivation; a shared rules replay used by the tests and the UI; source verified on Sourcify |

## License

MIT
