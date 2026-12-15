# Zama Community Forum thread (Season 5 Confidential Gaming category)

Title: Krampus Sack: a push-your-luck gift game with hidden hiding places, FHE elves and sealed dares (Season 5)

Body:

Hi all! This is my Season 5 entry.

**Play:** https://krampus-sack.vercel.app (no wallet needed) · **Code:** https://github.com/nikhil-pn/krampus-sack ·
**Contract:** 0xA991EB979262100FE12F1D9f29A101c78212eA7b (Sepolia, v6)

**The game.** You and three elves draw from a sack of 16 wrapped gifts over 4 rounds. One of your four gifts is a sure
Krampus and another a sure jackpot, and nobody can see which. Each round you choose to reach or to stay by the fire,
which banks your haul. You also hold one bell: if you pull Krampus while you have it, he is re-planted into the path of
the elf you named. The elves gang up on the leader, computed as an encrypted argmax, so a hidden lead makes you a target.

**What stays encrypted:**
- the sack itself (`FHE.randEuint8(16)` per slot);
- the hiding places: one 8-bit FHE draw mod 12 picks the (Krampus, jackpot) pair, and all four of the guest's gifts are
  rewritten with `FHE.select`, so the write pattern is the same for every sack;
- reach/stay;
- the re-plant, done as an oblivious `select` over the next 3 slots;
- all hauls, and the elves' choices.

At the end only the winning seat is made publicly decryptable and verified with `FHE.checkSignatures`. The guest's haul
is paid as a confidential cUSDT (ERC-7984) transfer, ×3 if they won (selected under FHE). Then the guest alone can
decrypt a recap: where Krampus and the jackpot were, their rank, and most rounds in which an elf's bell ambushed them.

**Sealed dares.** Before round 1 you can seal a dare: two encrypted inputs saying which of your rival's four gifts is
Krampus and which is the jackpot. The rival plays your sack (the same 12 elf-gift handles and elf thresholds) with those
places, and gets ACL access to them only at their own `openSack`. When both sacks are open, the second `openSack`
compares the hauls with `FHE.gt`/`FHE.lt`, with a tie going to an `FHE.randEbool` coin. Only that outcome is made publicly
decryptable, and `settleDuel` checks the KMS proof and pays the winner. Note that a tie is visible (it has its own
outcome codes), so each player learns that the hauls were equal.

An independent review of v5 found four ways to abuse duels and the daily cap. v6 fixes all four: a duelled sack pays
only through the dare prize, a reveal after a void taints the unfinished partner game, the daily paid slot is taken at
fill, and dares must be sealed before play, with a forfeit for whoever refuses to open.

**Things that may be useful to other builders:**
- One round, meaning 4 seats with ~150 FHE ops, fits in a single transaction under the HCU limits.
- To hide encryption latency (8–25 s per input on the testnet relayer), the browser encrypts all 20 possible moves of a
  game in one proof, shuffled client-side. Each round then picks its handles and reuses the proof. We verified that
  reusing a proof across transactions works on Sepolia.
- Non-power-of-two ranges: for the 12 hiding-place pairs we used `rem(randEuint8(), 12)` and documented the bias
  (21/256 or 22/256 per pair) rather than hide it.
- `FHE.fromExternal` with an **empty** proof accepts any handle the caller is already allowed on, including the trivial
  `asEbool(true)` you may have granted every player. Require `proof.length != 0` if your inputs must be secret.
- An opt-in "reveal the sack" step feeds one shared replay file used by the tests, a browser verify page and a terminal
  verifier (`scripts/verify.ts`, your own RPC, no key).

Feedback welcome, especially on the oblivious layout write and the dare design.

*This project is not audited, endorsed or operated by Zama. Use at your own risk.*
