# 3-minute pitch video: script and shot list

The rules require a real person on camera. AI-generated video or voice will not be considered.
The video can be at most 3:00. Aim for 2:45.

Where to post it:
- Preferred: post the video on X with @zama and #ZamaDeveloperProgram, and put the X link in the form.
- Fallback: YouTube (unlisted is fine) or Loom.

Setup:
- Face cam (laptop or phone) in a corner over a screen recording of https://krampus-sack.vercel.app in Chrome.
- Start a fresh browser profile, or clear site data, so the drip and the "sealing your moves" step show.
- Encrypting and mining take time, so record the game once in full and speed up the waits ×4 in the edit,
  with a small "×4" label on screen. Never cut a result: judges want to see a real round.

| time | on screen | say (casually; don't read it word for word) |
|---|---|---|
| 0:00–0:15 | face, full screen | "Every on-chain mystery box is already open. Anyone can read the contract's storage and see what's inside. So I built a sack that stays shut. This is Krampus Sack." |
| 0:15–0:35 | site hero, then the table | "You and three elves reach into a sack of sixteen gifts over four rounds. Krampus is in there, and every round there's more of him. Stay by the fire to bank your haul. You get one bell: if Krampus grabs you, ring it and slip him into an elf's path. And the elves gang up on whoever's leading, which might be me, and I can't see their scores." |
| 0:35–0:50 | lobby: "your 20 moves are sealed" → click Fill a new sack | "No wallet popups. The page gives you a burner wallet and test gas, and it encrypts every move you could make in one proof, in the background. Then each round is one transaction." |
| 0:50–1:25 | round 1: point at Krampus 2/16, pick an elf, click Reach in, (×4 wait), unwrap animation | "I reach in and plan my bell on Tinsel. One transaction: me and all three elves draw inside FHE. Now only I can decrypt what I pulled: a big gift, plus five." |
| 1:25–1:45 | point at the two side panels | "On the left, what I see. On the right, what the chain sees: ciphertext handles. The elves' hauls, who stayed, where Krampus went: all encrypted. If any of it were public, the game breaks, because you'd know where he is and exactly when to stop." |
| 1:45–2:10 | rounds 2–4 fast; ideally show a "Krampus! Your bell rang" moment; stay in round 4 | "The elves aren't a server bot. They decide under encryption with their own hidden thresholds, and they aim Krampus at the leader, computed on encrypted scores. So if I'm quietly ahead, I'm the target, and I can't tell. Round four, the odds are five in sixteen, so I stay by the fire." |
| 2:10–2:30 | Open the sack → crown → "Your stocking: N cUSDT" | "Opening the sack computes the winner on ciphertexts. Only the winning seat is revealed, with a KMS proof checked on-chain. Losers leak nothing. My haul is paid in confidential cUSDT, an ERC-7984 token, and it's tripled if I win. The contract picks times-three or times-one under encryption, so only I can see how much I got." |
| 2:30–2:50 | click "Reveal and verify" → verify page "Fair: replay matches the chain" | "And if you want proof, publish the whole game. Your browser decrypts every draw, the elves' hidden thresholds and the final scores, and re-derives every elf move: everything matches the chain." |
| 2:50–3:00 | face | "Krampus Sack. Live on Sepolia, code on GitHub. Go see if you can beat the elves." |

Do not say "Zama" in the project name. Saying "built on the Zama Protocol / FHEVM" is fine.
