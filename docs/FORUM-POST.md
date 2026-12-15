# Zama Community Forum thread (Season 5 Confidential Gaming category)

Title: Krampus Sack: a push-your-luck gift game with an encrypted sack, FHE elves and a secret bell re-plant (Season 5)

Body:

Hi all! This is my Season 5 entry.

**Play:** https://krampus-sack.vercel.app (no wallet needed) · **Code:** https://github.com/nikhil-pn/krampus-sack ·
**Contract:** 0x5fDd1d6967de264FC61826Cc2d5F596E66B5f052 (Sepolia, v5)

**The game.** You and three elves draw from a sack of 16 wrapped gifts over 4 rounds. Krampus is hidden in the sack,
and his odds rise each round. Each round you choose to reach or to stay by the fire, which banks your haul. You also
hold one bell: if you pull Krampus while you have it, he is re-planted into the path of the elf you named. The elves gang up on the
leader: they aim Krampus at whoever leads, computed as an encrypted argmax, so a hidden lead makes you a target.

**What stays encrypted:**
- the sack itself (`FHE.randEuint8(16)` per slot);
- reach/stay;
- the re-plant, done as an oblivious `select` over the next 3 slots;
- all hauls;
- the elves' choices.

At the end an encrypted argmax runs, and only the winning seat is made publicly decryptable and verified with
`FHE.checkSignatures`. The guest's haul is paid as a confidential cUSDT (ERC-7984) transfer, ×3 if they won (selected under FHE).

**Duels.** You can offer your sack to a friend, who then plays the exact same sealed sack: the rival's game reuses the
challenger's 16 draw handles and elf thresholds, which stay contract-only. Neither player can decrypt the other's haul.
When both sacks are open, the second `openSack` compares the two hauls with `FHE.gt`/`FHE.lt` (a tie goes to an
`FHE.randEbool` coin) and makes only that outcome publicly decryptable; `settleDuel` checks the KMS proof and pays the
winner. Our own attack suite pushed us into three duel fixes: opt-in offers (otherwise a stranger could lock your
reveal), a one-hour void, and paying the rival only through the duel prize (the challenger has seen four of the shared
draws, so a self-duel could otherwise farm payouts).

**Things that may be useful to other builders:**
- One round, meaning 4 seats with ~150 FHE ops, fits in a single transaction (~9.1M gas) under the HCU limits.
- To hide encryption latency (8–25 s per input on the testnet relayer), the browser encrypts all 20 possible moves of a
  game in one proof, shuffled client-side. Each round then picks its handles and reuses the proof. We verified that
  reusing a proof across transactions works on Sepolia.
- There is an opt-in "reveal the sack" step, plus a verify page that public-decrypts the history and replays it in the
  browser, and a terminal verifier (`scripts/verify.ts`) that does the same with your own RPC and no key.
- `FHE.fromExternal` with an **empty** proof accepts any handle the caller is already allowed on, including the trivial
  `asEbool(true)` you may have granted every player. Require `proof.length != 0` if your inputs must be secret.

Feedback welcome, especially on the oblivious re-plant and the bundle trick.

*This project is not audited, endorsed or operated by Zama. Use at your own risk.*
