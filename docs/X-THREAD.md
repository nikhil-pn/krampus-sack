# X thread (post from the owner's account; the video can be the first post)

Rules: tag @zama and #ZamaDeveloperProgram. Posting the pitch video on X and putting that link in the form is preferred.

1/
Every on-chain mystery box is already open: anyone can read the storage.

So I built one that stays shut. 🎁

Krampus Sack: a push-your-luck gift game where the sack, the elves' moves and every haul stay encrypted on-chain.

Built on @zama's FHEVM for #ZamaDeveloperProgram S5.
[video]

2/
You and 3 elves reach into 16 wrapped gifts over 4 rounds.
Krampus hides in the sack, and his odds rise every round (2/16 → 5/16).
Stay by the fire to bank your haul.
Pull him with your one bell and you slip him into an elf's path. Nobody sees where.

3/
Why it needs FHE: the game breaks 3 ways if the state is public.
• a public sack shows where Krampus is
• a public bell shows who you targeted
• public hauls make the stopping point obvious
Here all three are ciphertexts the contract computes on blind.

4/
The elves aren't a server bot: they decide inside FHE in the same transaction, so not even the deployer sees their hands.
At the end, an encrypted argmax reveals ONLY the winning seat (KMS proof checked on-chain).
Your haul is paid in confidential cUSDT (ERC-7984).

5/
Fair and checkable: every gift is FHE.randEuint8(16) against published odds.
After a game you can publish the full history, and the verify page replays it in your browser: 16/16 events must match the chain.

6/
No wallet popups: a burner + gas drip, and all 20 possible moves are encrypted in ONE shuffled proof up front, so each round is a single tx.

Play: https://krampus-sack.vercel.app
Code: https://github.com/nikhil-pn/krampus-sack

Not audited, endorsed or operated by Zama. Testnet only.
