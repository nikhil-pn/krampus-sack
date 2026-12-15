# X thread (post from the owner's account; the video can be the first post)

Rules: tag @zama and #ZamaDeveloperProgram. Posting the pitch video on X and putting that link in the form is preferred.
No emojis. Each post below is under 280 characters as written (checked with a character count).

1/
Every on-chain mystery box is already open: anyone can read the storage.

So I built one that stays shut.

Krampus Sack: a push-your-luck gift game where the sack, the elves' moves and every haul stay encrypted on-chain.

Built on @zama's FHEVM for #ZamaDeveloperProgram S5.

2/
You and 3 elves draw from 16 wrapped gifts over 4 rounds.
One of your 4 gifts is a sure Krampus, another a jackpot. Nobody sees which.
Stay by the fire to bank your haul.
Pull Krampus with your bell in hand: he goes to an elf.
The elves gang up on whoever leads.

3/
Why FHE: the game breaks if the state is public.
- public hiding places: stay before your Krampus, reach for your jackpot
- public hauls: you'd see you're the target
- a public re-plant: the target dodges
The places are drawn in FHE and all 4 gifts rewritten with FHE.select.

4/
Dare a friend. You hide Krampus and the jackpot in their sack; they hide them in yours when they accept. Both sealed.
You play the same sack vs the same elves, at the same time.
The chain compares the hidden hauls under FHE and publishes only who won, or a tie (+30 cUSDT).

5/
At the end only the winning seat is revealed (KMS proof checked on-chain).
Your haul is paid in confidential cUSDT (ERC-7984), x3 if you win.
Then only you can decrypt a recap: where Krampus and the jackpot hid, your place, and the rounds an elf ambushed you.

6/
Fair and checkable: FHE.randEuint8 against published odds.
Publish a finished game and it replays in your browser or a terminal with no key. The verify page tells the story of the night.
60 tests in CI. Two blind reviews found 9 issues; 8 fixed, 1 documented.

7/
Play (no wallet, no popups): https://krampus.exprmnts.fun
Code: https://github.com/nikhil-pn/krampus-sack
Contract (Sepolia, v7): 0x952272977B7b2D0A85b1405da0B3E4bA9cEF356F

Not audited, endorsed or operated by Zama. Testnet only.
