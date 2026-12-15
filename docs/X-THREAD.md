# X thread (post from the owner's account; the video can be the first post)

Rules: tag @zama and #ZamaDeveloperProgram. Posting the pitch video on X and putting that link in the form is preferred.
No emojis. Each post is under 280 characters once the placeholders are filled.

1/
Every on-chain mystery box is already open: anyone can read the storage.

So I built one that stays shut.

Krampus Sack: a push-your-luck gift game where the sack, the elves' moves and every haul stay encrypted on-chain.

Built on @zama's FHEVM for #ZamaDeveloperProgram S5.
[video]

2/
You and 3 elves draw from 16 wrapped gifts over 4 rounds.
One of your 4 gifts is a sure Krampus, another a sure jackpot. Nobody sees which.
Stay by the fire to bank your haul.
Pull Krampus with your bell in hand: he goes to an elf.
The elves gang up on whoever leads. Maybe you.

3/
Why FHE: the game breaks if the state is public.
- public hiding places: stay before your Krampus, reach for your jackpot
- public hauls: you'd see you're the target
- a public re-plant: the target dodges
The places are drawn in FHE, and all 4 gifts rewritten with FHE.select.

4/
Dare a friend: seal, encrypted, which of their 4 gifts is Krampus and which is the jackpot.
They play your sack vs the same elves and learn it only when their sack is open.
The chain compares the hidden hauls under FHE and publishes who won (+30 cUSDT). Ties: Krampus's coin.

5/
At the end only the winning seat is revealed (KMS proof checked on-chain).
Your haul is paid in confidential cUSDT (ERC-7984), x3 if you win.
Then only you can decrypt a recap: where Krampus and the jackpot hid, your place, and the rounds an elf's bell ambushed you (most of them; see SECURITY.md).

6/
Fair and checkable: FHE.randEuint8 against published odds.
Publish a finished game and it replays in your browser or a terminal with no key, hiding places included. The verify page tells the story of the night.
56 tests in CI, incl. 4 exploits from an independent review, fixed.

7/
Play (no wallet, no popups): https://krampus-sack.vercel.app
Code: https://github.com/nikhil-pn/krampus-sack
Contract (Sepolia): 0xA991EB979262100FE12F1D9f29A101c78212eA7b

Not audited, endorsed or operated by Zama. Testnet only.
