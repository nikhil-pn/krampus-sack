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
| 0:00–0:12 | face, full screen | "Every on-chain mystery box is already open. Anyone can read the contract's storage and see what's inside. So I built a sack that stays shut. This is Krampus Sack." |
| 0:12–0:30 | site hero, then the table | "You and three elves reach into a sack of sixteen wrapped gifts over four rounds. Krampus is in there, and every round there's more of him. Stay by the fire to bank your haul. You get one bell: if Krampus grabs you, ring it and slip him into an elf's path. And the elves gang up on whoever's leading, which might be me, and I can't see their scores." |
| 0:30–0:42 | lobby: "your 20 moves are sealed" → click Fill a new sack | "No wallet popups. The page gives you a burner wallet and test gas, and encrypts every move you could make in one proof, up front. Then each round is one transaction." |
| 0:42–1:10 | round 1: point at the odds, pick an elf, click Reach in, (×4 wait), unwrap animation | "I reach in and plan my bell on Tinsel. One transaction: me and all three elves draw inside FHE. Now only my key can decrypt what I pulled." |
| 1:10–1:25 | point at the two side panels | "Left: what I see. Right: what the chain sees, ciphertext handles. The elves' hauls, who stayed, where Krampus went: all encrypted. If any of it were public the game breaks: you'd know where he is and exactly when to stop." |
| 1:25–1:45 | rounds 2–4 fast; ideally a "Krampus! Your bell rang" moment | "The elves aren't a server bot: they decide under encryption, with hidden thresholds, and aim Krampus at the leader, computed on encrypted scores. Round four, five in sixteen, so I stay by the fire." |
| 1:45–2:00 | Open the sack → crown → "Your stocking: N cUSDT" | "Opening the sack finds the winner on ciphertexts. Only the winning seat is revealed, with a KMS proof checked on-chain. My haul is paid in confidential cUSDT, ERC-7984, tripled if I win." |
| 2:00–2:30 | click **Offer and copy link** → second window (phone or private window) → Accept the duel → its first round → both results: "You won the duel" / "Your rival won the duel" → the duel page | "Now the part you can't do on a transparent chain: I dare a friend to play my exact sealed sack. Same sixteen ciphertexts, same elves. Neither of us can see the other's haul, so neither knows what score to beat. When both sacks are open, the contract compares our hauls under FHE and publishes one thing: who won. A tie goes to Krampus's coin, an encrypted random bit." |
| 2:30–2:48 | click "Reveal and verify" → "Fair: replay matches the chain"; flash the terminal verifier | "And if you want proof, publish the whole game: every draw, the elves' hidden thresholds, every move, replayed in your browser or from a terminal with no key. Everything matches the chain. We also attacked it ourselves: forty-two tests in CI." |
| 2:48–3:00 | face | "Krampus Sack. Live on Sepolia, code on GitHub. Go beat the elves, then dare a friend." |

Recording tips for the duel: start the second player (phone or a private window) right after you offer, so its rounds run
while you play yours. Show the *same* "same sealed sack" badge on both screens. If time is short, record the duel
first and the solo game second, then put them in script order in the edit.

Do not say "Zama" in the project name. Saying "built on the Zama Protocol / FHEVM" is fine.
