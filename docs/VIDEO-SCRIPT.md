# 3-minute pitch video: script and shot list (v7 dare flow)

The rules require a real person on camera and a real voice. AI-generated video or voice will not be considered,
and that includes a music bed with vocals. The video can be at most 3:00. Keep it under 2:50.

Where to post it:
- Preferred: post the video on X with @zama and #ZamaDeveloperProgram, and put the X link in the form.
- Fallback: YouTube (unlisted is fine) or Loom.

Setup:
- Face cam (laptop or phone) in a corner over a screen recording of https://krampus.exprmnts.fun in Chrome on the
  desktop. A second player on a phone for the dare. Use a fresh browser profile on both (or clear site data) so the gas
  drip and "Sealing your 20 possible moves" show.
- Encrypting and mining take time. Speed up every wait x4 in the edit, with a small "x4" label on screen. Never cut a
  result: judges want to see a real round.
- Lead with the feeling, not the plumbing. The burner wallet, gas drip and move bundle get one caption, no voice time.

**How a v7 dare works (so the takes make sense).** One dare carries the whole video. The desktop fills a sack and seals
where Krampus and the jackpot hide in the friend's sack. The desktop's own sack then **waits**: the contract refuses
round 1 (`WaitingForRival`) until the friend accepts. The friend accepts by sealing where Krampus and the jackpot hide in
the desktop's sack. Then both play at the same time: the same 12 elf gifts, the same other draws, the same three elves,
each against the layout the other chose. A dared sack is paid only through the dare prize, so the money shot is the
verdict (+30 cUSDT), not a x3 payout. Reveal unlocks once the dare is settled, which sets up the ending: the story of
the night.

| time | on screen | say (casually; don't read it word for word) |
|---|---|---|
| 0:00–0:10 | face, full screen | "Every on-chain mystery box is already open: anyone can read the contract's storage. So I built a sack that stays shut. This is Krampus Sack." |
| 0:10–0:28 | site hero, then the table. Caption: "no wallet, no popups" | "Four rounds, sixteen wrapped gifts, me and three elves. One of my four gifts is a sure Krampus and another is the jackpot, and I can't see which. I get one bell: if Krampus grabs me, I ring it and slip him into an elf's path. The elves gang up on whoever's leading, and I can't see their scores." |
| 0:28–0:42 | desktop: **Fill a new sack** → dare picker: Krampus in their gift **2**, jackpot in gift **4** → **Seal the dare and copy link** (x4) → "Your dare is sealed" | "I'm going to dare my friend. I hide Krampus in her second gift and the jackpot in her fourth. That's encrypted in my browser. She finds out only when her own sack is open." |
| 0:42–1:00 | phone opens the link: **You have been dared** → "Hide Krampus and the jackpot in their sack." → picks two gifts → **Seal and accept the dare** (x4). Desktop: "Your rival accepted and sealed your sack" | "And she does the same to me. She picks where my Krampus and my jackpot hide, seals it, and accepts. My sack waited for this: the contract won't let me play until she's hidden things in it. Now we both play the same sack, same elves, each against a layout the other one chose." |
| 1:00–1:15 | desktop round 1: pick an elf for the bell, **Reach** (x4), the unwrap; point at the two side panels | "Round one. One transaction: me and all three elves draw inside FHE. Left is what I see. Right is what the chain sees: ciphertext handles. If any of that were public, I'd just stay by the fire before my Krampus." |
| 1:15–1:35 | rounds 2–3: **"Krampus! Your bell rang."** Phone rounds in a corner, sped up | "There he is. My bell rang, and I slipped him at the leading elf. Nobody saw it happen, and my bell is spent. My jackpot is still out there somewhere, so I reach once more…" |
| 1:35–1:42 | round 4: **Stay** by the fire | "…and I stay by the fire for the last round. Plus one, and no more Krampus." |
| 1:42–2:00 | desktop: **Open the sack** → crown → the recap, zoom on "Your rival hid Krampus in gift …" | "I open. The contract finds the winner on scores it can't see and reveals only the winning seat, with a KMS proof. And only I get my recap: where she hid my Krampus and my jackpot, my place at the table, and whether an elf ambushed me." |
| 2:00–2:15 | phone opens → the verdict at the top of both result screens; her recap: "Your rival hid Krampus in gift 2" | "She opens. The contract compares our two hidden hauls under FHE and publishes only the result, the verdict you see on both screens. Thirty cUSDT, paid confidentially. Neither of us ever saw the other's haul, or the other's layout until our own sack was open." |
| 2:15–2:38 | desktop: **Reveal and verify this sack** → "Fair: replay matches the chain" → **The story of the night** (zoom, read one line about you) | "Now the part I never saw while playing. I publish the whole game and it replays: every draw, every elf move, the hiding places, all matching the chain. And here's the story of the night. [read a line, e.g. "Round 2: Holly pulled Krampus, rang the bell and slipped him into Guest's round-3 gift."] That was aimed at me, because I was leading, and I couldn't see it." |
| 2:38–2:48 | face. Overlay for 3 s: "60 tests in CI · we attacked it ourselves" | "Krampus Sack. Live on Sepolia, code on GitHub. Go beat the elves, then dare a friend." |

**No second person on the day?** Accept one of the lobby's open dares instead (the lobby keeper plays the other side;
it is a script, so say "the lobby's dare", not "my friend"). The rest of the script holds.

**If the dare ties:** own it on camera. "Same haul, so Krampus's encrypted coin decides." The verdict says it was a
tie, so don't say "neither of us knows the other's number" over a tie: each of you now knows the other's haul matched
yours.

**If the story has no line about you:** read the most dramatic line (a haul lost to Krampus, or a bell wasted on a seat
already by the fire), and say what it means: "none of this was visible while we played."

Recording tips:
- **The desktop must wait for the accept before round 1.** Pressing Reach on a sealed dare before the phone accepts
  fails (`WaitingForRival`). Wait for "Your rival accepted and sealed your sack", then play.
- Seal the dare before round 1 (the contract refuses a dare after that: `TooLate`), and send the link to the phone at once.
- Start the phone's rounds right after the accept, so both sacks are played while you talk.
- If time is short, record the two screens separately and cut them together in script order.
- Record two takes if you can, and keep the one with "Krampus! Your bell rang." on camera.

Do not say "Zama" in the project name. Saying "built on the Zama Protocol / FHEVM" is fine.
