// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint8, euint64, ebool, externalEuint8, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @title Krampus Sack
/// @notice A push-your-luck gift game for one guest and three elves, played on encrypted state.
///
/// The sack holds 16 wrapped gifts. Each one is an independent on-chain random draw, made
/// at the start of the game, against a published odds table. Over 4 rounds, every seat
/// reaches into the sack once per round, in seat order.
/// Each round the guest sends two encrypted choices:
///   - reach or stay. Staying banks your haul and earns +1 per round by the fire. Nobody
///     can tell who stayed: every seat still appears to reach.
///   - a bell plan. If you pull Krampus while you still hold your bell, Krampus is slipped
///     into the sack in front of the elf you named.
/// The three elves play the same rules inside FHE, so even the house cannot see their choices.
/// They read the encrypted hauls and aim Krampus at whoever leads, so a hidden lead is a target,
/// and an elf that is behind the leader keeps reaching past its own stop threshold.
/// When the sack is empty, an encrypted argmax picks the biggest haul. Only the winning seat
/// is made public. The guest's haul is paid as a confidential cUSDT (ERC-7984) transfer, tripled
/// if the guest won. The amount stays private because the haul does (the crowned seat is public,
/// so the multiplier itself is not a secret).
///
/// Hiding places: every fresh sack hides one sure Krampus and one sure jackpot among the guest's
/// four gifts, placed by the house inside FHE and written obliviously.
///
/// Dares (v7, symmetric): before round 1 you seal, encrypted, where Krampus and the jackpot hide in
/// your rival's sack, and wait. Your rival seals where they hide in yours when they accept. Both sacks
/// share the same 12 elf gifts, the same other draws and the same three elves; each player meets the
/// hiding places the other chose, and nobody can see either layout. Neither player can decrypt the other's
/// haul; when both sacks are open the contract compares the two hauls under FHE and reveals only who won.
/// A duelled sack is paid only through the duel prize.
contract KrampusSack is ZamaEthereumConfig {
    // ---------------------------------------------------------------- constants

    uint8 public constant SEATS = 4;
    uint8 public constant ROUNDS = 4;
    uint8 public constant SLOTS = 16;

    /// @dev Event codes a seat can get for one slot (euint8).
    uint8 public constant EV_COAL = 0;
    uint8 public constant EV_SMALL = 1;
    uint8 public constant EV_BIG = 2;
    uint8 public constant EV_JACKPOT = 3;
    uint8 public constant EV_KRAMPUS_SLIPPED = 4; // bell rang, Krampus re-planted
    uint8 public constant EV_KRAMPUS_TOOK = 5; // no bell, haul emptied
    uint8 public constant EV_STAYED = 6; // by the fire, slot burnt unopened

    /// @dev Gift values in whole cUSDT.
    uint8 public constant SMALL = 2;
    uint8 public constant BIG = 5;
    uint8 public constant JACKPOT = 15;
    uint8 public constant FIRE_BONUS = 1;

    /// @notice A slot is Krampus when its draw r is below 2 + round (2/16 in round 1 → 5/16 in round 4).
    uint8 public constant KRAMPUS_BASE = 2;
    /// @notice Otherwise the gift is: r < 6 coal, r < 11 small, r < 15 big, r == 15 jackpot.
    uint8 public constant COAL_BELOW = 6;
    uint8 public constant SMALL_BELOW = 11;
    uint8 public constant BIG_BELOW = 15;

    uint64 public constant UNIT = 1e6; // cUSDT has 6 decimals
    uint8 public constant PAID_GAMES_PER_DAY = 10;
    /// @notice Winning the sack triples the guest's payout; losing pays the haul as is.
    uint64 public constant WIN_MULTIPLIER = 3;
    /// @notice Paid by the house to the winner of a duel, in whole cUSDT (public: the duel winner is public).
    /// A duelled sack pays nothing at openSack, on either side: both are paid only through this prize (see openSack).
    uint64 public constant DUEL_PRIZE = 30;
    /// @notice At most this many duel prizes per address per day (each later win still counts, unpaid).
    uint8 public constant DUEL_PRIZES_PER_DAY = 5;

    /// @dev Duel outcomes, as decrypted from the encrypted comparison.
    /// Duel outcomes. Equal hauls are settled by Krampus's coin, an FHE random bit drawn when the duel is
    /// judged, and the outcome says so (1 or 3), so a duel always has a winner.
    uint8 public constant DUEL_CHALLENGER_WON = 0;
    uint8 public constant DUEL_TIE_CHALLENGER = 1;
    uint8 public constant DUEL_RIVAL_WON = 2;
    uint8 public constant DUEL_TIE_RIVAL = 3;
    /// @notice After this long from the rival's accept, a duel that is not judged yet can be voided by anyone.
    uint64 public constant DUEL_WINDOW = 6 hours;

    enum Status {
        None,
        Playing,
        Opened, // sack opened, winner seat awaiting its public-decryption proof
        Crowned // winner seat verified on-chain
    }

    struct Game {
        address guest;
        Status status;
        uint8 round; // rounds played so far, 0..4
        uint8 winnerSeat; // public only once Crowned
        bool sackRevealed; // the guest chose to make the full history public
        uint64 startedAt;
        euint8[16] slots; // live sack (re-plants overwrite)
        euint8[16] origin; // original draws, kept for verification
        euint8[16] events; // what happened at each slot (event code)
        euint8[16] plans; // the bell plan the drawer of each slot used (depth 1..4)
        euint8[4] haul;
        euint8[4] threshold; // elf stop thresholds (seat 0 unused)
        ebool[4] active;
        ebool[4] bell;
        euint8 whisper; // seat of the leading elf, readable by the guest only
        euint8 winner; // encrypted argmax over hauls
        // Hiding places: one of the guest's four gifts is a sure Krampus, another a sure jackpot.
        euint8[4] base; // the guest's four draws before the hiding places were written (contract only)
        euint8 trap; // round 0..3 whose guest gift is Krampus (house-drawn, or sealed by a duel challenger)
        euint8 treat; // round 0..3, never the trap's, whose guest gift is the jackpot
        euint8 rank; // the guest's place at the table, 1..4 (private recap at openSack)
        euint8 ambush; // bit r set: an elf's bell put Krampus into the guest's gift in round r (set by the re-plant itself)
        bool paid; // holds one of the guest's paid slots for the day, decided when the sack was filled
        bool tainted; // the duel partner revealed the shared sack while this game was unfinished: its crown doesn't count
    }

    IERC7984 public immutable token;
    uint256 public gameCount;
    mapping(uint256 => Game) private _games;
    mapping(address => uint256) public lastGameOf;
    mapping(address => uint256) public crowns;
    mapping(address => uint256) public gamesPlayed;
    mapping(address => mapping(uint256 => uint8)) public paidGamesOn; // guest => day => count

    enum DuelState {
        None, // no rival yet (or not a duel)
        Live, // a rival accepted; one or both sacks still being played
        Judged, // both sacks opened; the encrypted comparison is publicly decryptable
        Settled, // outcome verified on-chain, prize paid
        Void, // abandoned: not judged within DUEL_WINDOW of the accept; reveals unlocked
        Cancelled // the challenger withdrew the offer before anyone accepted; their sack plays as a solo game
    }

    struct Duel {
        uint256 rival; // the rival's game id (same sealed sack)
        DuelState state;
        uint8 outcome; // DUEL_* once Settled
        euint8 result; // encrypted comparison of the two hauls
        euint8 trap; // the challenger's sealed hiding places for the rival's copy
        euint8 treat; // (the rival's sealed hiding places for the challenger are the challenger game's trap/treat)
    }

    /// @dev Keyed by the challenger's game id. A sack can be duelled once.
    mapping(uint256 => Duel) private _duels;
    /// @notice rival game id => challenger game id (0 if the game is not a duel rival).
    mapping(uint256 => uint256) public challengeOf;
    mapping(address => uint256) public duelWins;
    /// @notice A sack can only be duelled if its guest offered it (nobody can drag you into a duel).
    mapping(uint256 => bool) public duelOffered;
    /// @notice address => day => duel prizes paid (capped at DUEL_PRIZES_PER_DAY).
    mapping(address => mapping(uint256 => uint8)) public duelPrizesOn;

    event GameStarted(uint256 indexed id, address indexed guest);
    event RoundPlayed(uint256 indexed id, address indexed guest, uint8 round);
    event SackOpened(uint256 indexed id, address indexed guest, bytes32 winnerHandle, bool paid);
    event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat);
    event SackRevealed(uint256 indexed id, address indexed guest);
    event DuelOffered(uint256 indexed challengeId, address indexed challenger);
    event DuelVoided(uint256 indexed challengeId, uint256 indexed rivalId);
    event DuelForfeited(uint256 indexed challengeId, address winner);
    event DuelCancelled(uint256 indexed challengeId);
    event DuelAccepted(uint256 indexed challengeId, uint256 indexed rivalId, address challenger, address rival);
    event DuelJudged(uint256 indexed challengeId, bytes32 resultHandle);
    event DuelSettled(uint256 indexed challengeId, uint256 indexed rivalId, uint8 outcome, address winner);

    error NotYourGame();
    error WrongStatus();
    error SackNotEmpty();
    error SackEmpty();
    error BadSeat();
    error NoSuchGame();
    error OwnSack();
    error DuelTaken();
    error SackPublic();
    error DuelPending();
    error EmptyProof();
    error NotOffered();
    error TooEarly();
    error AlreadyOffered();
    error TooLate();
    error WaitingForRival();

    constructor(IERC7984 token_) {
        token = token_;
    }

    // ---------------------------------------------------------------- game flow

    /// @notice Fill a new sack for msg.sender. 16 gifts + 3 elf temperaments are drawn on-chain.
    function newGame() external returns (uint256 id) {
        id = _fill(msg.sender, 0);
    }

    /// @notice Offer your sack as a sealed dare: choose, encrypted, which of the rival's four gifts
    /// hides Krampus (`trapIn`) and which hides the jackpot (`treatIn`), rounds 0..3. Values are
    /// reduced mod 4 and the jackpot is moved one gift on if both were put in the same gift.
    /// The rival gets your elves, your elves' gifts and your other draws, with your hiding places,
    /// and learns them only when their own sack is open. Guest only, once, before playing round 1.
    /// Your sack then waits: you play it once a rival has accepted and sealed your hiding places
    /// (or you cancel the dare and play it alone).
    function offerDuel(uint256 id, externalEuint8 trapIn, externalEuint8 treatIn, bytes calldata proof) external {
        Game storage g = _games[id];
        if (g.guest != msg.sender) revert NotYourGame();
        if (challengeOf[id] != 0) revert DuelTaken(); // a rival's game can't be duelled again
        if (g.sackRevealed) revert SackPublic();
        if (duelOffered[id]) revert AlreadyOffered();
        // Seal before you play: nobody can pick which sacks to offer after seeing how they went.
        if (g.status != Status.Playing || g.round != 0) revert TooLate();
        if (proof.length == 0) revert EmptyProof();
        (euint8 trap, euint8 treat) = _normalise(FHE.fromExternal(trapIn, proof), FHE.fromExternal(treatIn, proof));
        FHE.allow(trap, msg.sender);
        FHE.allow(treat, msg.sender);
        Duel storage d = _duels[id];
        d.trap = trap;
        d.treat = treat;
        duelOffered[id] = true;
        emit DuelOffered(id, msg.sender);
    }

    /// @dev Positions 0..3, never equal: trap & 3; treat & 3, moved to (trap + 1) & 3 on a clash.
    function _normalise(euint8 trap, euint8 treat) internal returns (euint8, euint8) {
        trap = FHE.and(trap, uint8(3));
        treat = FHE.and(treat, uint8(3));
        treat = FHE.select(FHE.eq(treat, trap), FHE.and(FHE.add(trap, uint8(1)), uint8(3)), treat);
        FHE.allowThis(trap);
        FHE.allowThis(treat);
        return (trap, treat);
    }

    /// @dev House hiding places for a fresh sack: one of the 12 ordered (trap, treat) pairs from a
    /// single 8-bit draw mod 12 (each pair 21 or 22 in 256, within 0.3 points of uniform).
    function _houseLayout() internal returns (euint8 trap, euint8 treat) {
        euint8 pair = FHE.rem(FHE.randEuint8(), uint8(12));
        trap = FHE.div(pair, uint8(3));
        treat = FHE.and(FHE.add(FHE.add(trap, FHE.rem(pair, uint8(3))), uint8(1)), uint8(3));
        FHE.allowThis(trap);
        FHE.allowThis(treat);
    }

    /// @dev Oblivious write of the guest's four gifts: all four are rewritten from `base`, the trap's
    /// becomes Krampus (0) and the treat's the jackpot (15). Nobody gains access to `base`.
    function _hide(Game storage g, euint8 trap, euint8 treat) internal {
        euint8 k = FHE.asEuint8(0);
        euint8 j = FHE.asEuint8(JACKPOT);
        for (uint256 r = 0; r < ROUNDS; r++) {
            euint8 v = FHE.select(FHE.eq(trap, uint8(r)), k, FHE.select(FHE.eq(treat, uint8(r)), j, g.base[r]));
            FHE.allowThis(v);
            g.slots[r * SEATS] = v;
            g.origin[r * SEATS] = v;
        }
        g.trap = trap;
        g.treat = treat;
    }

    /// @notice Accept a sealed dare and seal yours back: play game `challengeId`'s sack (same 12 elf gifts,
    /// same three elf temperaments, same other draws) with the challenger's sealed hiding places, and choose,
    /// encrypted, where Krampus (`trapIn`) and the jackpot (`treatIn`) hide in the challenger's sack. The
    /// challenger's four gifts are rewritten obliviously from their draws with your hiding places; they have
    /// not played yet, so nothing they saw depends on them. Neither of you can decrypt the other's haul or
    /// layout. When both sacks are open, the hauls are compared under FHE and only the outcome is public.
    /// One rival per sack; a rival's game can't be duelled again; a revealed or cancelled dare can't be taken.
    function acceptDuel(
        uint256 challengeId,
        externalEuint8 trapIn,
        externalEuint8 treatIn,
        bytes calldata proof
    ) external returns (uint256 id) {
        Game storage c = _games[challengeId];
        if (c.status == Status.None) revert NoSuchGame();
        if (c.guest == msg.sender) revert OwnSack();
        if (_duels[challengeId].rival != 0 || challengeOf[challengeId] != 0) revert DuelTaken();
        if (c.sackRevealed) revert SackPublic();
        if (!duelOffered[challengeId] || _duels[challengeId].state != DuelState.None) revert NotOffered();
        if (proof.length == 0) revert EmptyProof();
        id = _fill(msg.sender, challengeId);
        (euint8 trap, euint8 treat) = _normalise(FHE.fromExternal(trapIn, proof), FHE.fromExternal(treatIn, proof));
        FHE.allow(trap, msg.sender); // the rival can always read what they sealed
        FHE.allow(treat, msg.sender);
        _hide(c, trap, treat); // challenger still at round 0 (playRound refuses while waiting)
        _duels[challengeId].rival = id;
        _duels[challengeId].state = DuelState.Live;
        challengeOf[id] = challengeId;
        emit DuelAccepted(challengeId, id, c.guest, msg.sender);
    }

    /// @notice Withdraw a dare nobody has accepted yet; the sack then plays as a normal solo game
    /// (with its house hiding places, which nobody has seen). Guest only.
    function cancelDuel(uint256 id) external {
        if (_games[id].guest != msg.sender) revert NotYourGame();
        Duel storage d = _duels[id];
        if (!duelOffered[id] || d.state != DuelState.None) revert NotOffered();
        d.state = DuelState.Cancelled;
        emit DuelCancelled(id);
    }

    /// @dev New game for `guest`. copyFrom == 0: fresh random draws and house hiding places; otherwise
    /// reuse that game's elf draws, its guest draws before hiding, its elf thresholds, and the
    /// challenger's sealed hiding places (the handles stay contract-only, nobody gains access).
    function _fill(address guest, uint256 copyFrom) internal returns (uint256 id) {
        id = ++gameCount;
        Game storage g = _games[id];
        g.guest = guest;
        g.status = Status.Playing;
        g.startedAt = uint64(block.timestamp);
        Game storage src = _games[copyFrom];

        for (uint256 i = 0; i < SLOTS; i++) {
            euint8 r;
            if (copyFrom == 0) {
                r = FHE.randEuint8(16); // power-of-two bound: unbiased 0..15
                FHE.allowThis(r);
            } else {
                r = i % SEATS == 0 ? src.base[i / SEATS] : src.origin[i];
            }
            if (i % SEATS == 0) {
                g.base[i / SEATS] = r; // the guest's gift is written by _hide below
            } else {
                g.slots[i] = r;
                g.origin[i] = r;
            }
        }
        if (copyFrom == 0) {
            (euint8 trap, euint8 treat) = _houseLayout();
            _hide(g, trap, treat);
        } else {
            _hide(g, _duels[copyFrom].trap, _duels[copyFrom].treat);
        }
        euint8 zero = FHE.asEuint8(0);
        ebool yes = FHE.asEbool(true);
        FHE.allowThis(zero);
        FHE.allowThis(yes);
        g.ambush = zero;
        for (uint256 s = 0; s < SEATS; s++) {
            g.haul[s] = zero;
            g.active[s] = yes;
            g.bell[s] = yes;
            if (s > 0) {
                euint8 t;
                if (copyFrom == 0) {
                    // each elf stops once its haul reaches 6..13 (hidden)
                    t = FHE.add(FHE.randEuint8(8), 6);
                    FHE.allowThis(t);
                } else {
                    t = src.threshold[s];
                }
                g.threshold[s] = t;
            }
        }
        FHE.allow(zero, guest);
        FHE.allow(yes, guest);

        // The daily paid slot is taken when the sack is filled (not when it is opened), so a player can't
        // fill many sacks, read their own hauls and open only the best ones. A duel rival's game is never paid.
        if (copyFrom == 0) {
            uint256 day = block.timestamp / 1 days;
            if (paidGamesOn[guest][day] < PAID_GAMES_PER_DAY) {
                paidGamesOn[guest][day] += 1;
                g.paid = true;
            }
        }
        lastGameOf[guest] = id;
        gamesPlayed[guest] += 1;
        emit GameStarted(id, guest);
    }

    /// @notice Play one round. `reachIn` = reach (true) or stay (false); `planIn` = which elf (1..3)
    /// gets Krampus if you pull him while holding your bell. Any other value means "keep him out".
    /// The guest and the three elves all draw inside this single transaction.
    function playRound(uint256 id, externalEbool reachIn, externalEuint8 planIn, bytes calldata proof) external {
        Game storage g = _games[id];
        if (g.guest != msg.sender) revert NotYourGame();
        if (g.status != Status.Playing) revert WrongStatus();
        if (g.round >= ROUNDS) revert SackEmpty();
        // Moves must come with an input proof. Without one, FHE.fromExternal accepts any handle the
        // guest is already allowed on (e.g. the trivial `true`/`0` from newGame), which could put a move in the clear.
        if (proof.length == 0) revert EmptyProof();
        // A sealed dare waits for its rival: the rival's hiding places for this sack are written at accept.
        if (duelOffered[id] && _duels[id].state == DuelState.None) revert WaitingForRival();

        ebool reach = FHE.fromExternal(reachIn, proof);
        euint8 plan = FHE.fromExternal(planIn, proof);
        _seat(g, 0, reach, plan);

        // The elves gang up on whoever leads after the guest's draw. They read the encrypted hauls,
        // so a guest who is quietly ahead becomes the target without anyone, the guest included,
        // seeing the hauls. Ties go to the later seat: the guest is the target only when strictly
        // ahead of every elf (not when everyone is still at 0). An elf aims Krampus at the target's
        // next slot (d seats ahead); the target elf itself throws him out (plan 4).
        (euint8 target, euint8 best) = _target(g);
        for (uint256 s = 1; s < SEATS; s++) {
            // an elf reaches while below its hidden stop threshold, or while it is behind the leader
            ebool elfReach = FHE.or(FHE.lt(g.haul[s], g.threshold[s]), FHE.lt(g.haul[s], best));
            // d = (target - s) mod 4, as (target + 4 - s) % 4 in 0..3; d == 0 means "it's me"
            euint8 d = FHE.rem(FHE.add(target, uint8(SEATS - s)), uint8(SEATS));
            euint8 elfPlan = FHE.select(FHE.eq(d, uint8(0)), FHE.asEuint8(4), d);
            _seat(g, s, elfReach, elfPlan);
        }

        // Elf whisper: which elf is leading right now (seat 1..3). Readable by the guest only.
        euint8 leader = _leader(g, 1);
        FHE.allowThis(leader);
        FHE.allow(leader, msg.sender);
        g.whisper = leader;

        g.round += 1;
        emit RoundPlayed(id, msg.sender, g.round);
    }

    /// @dev Encrypted argmax of the hauls of seats from..3; ties go to the earlier seat.
    function _leader(Game storage g, uint256 from) internal returns (euint8 leader) {
        leader = FHE.asEuint8(uint8(from));
        euint8 best = g.haul[from];
        for (uint256 s = from + 1; s < SEATS; s++) {
            ebool ahead = FHE.gt(g.haul[s], best);
            best = FHE.select(ahead, g.haul[s], best);
            leader = FHE.select(ahead, FHE.asEuint8(uint8(s)), leader);
        }
    }

    /// @dev The elves' target: encrypted argmax of all four hauls, ties to the LATER seat, and the top haul.
    function _target(Game storage g) internal returns (euint8 target, euint8 best) {
        target = FHE.asEuint8(uint8(SEATS - 1));
        best = g.haul[SEATS - 1];
        for (uint256 i = SEATS - 1; i > 0; i--) {
            uint256 s = i - 1;
            ebool ahead = FHE.gt(g.haul[s], best);
            best = FHE.select(ahead, g.haul[s], best);
            target = FHE.select(ahead, FHE.asEuint8(uint8(s)), target);
        }
    }

    /// @dev Seat `s` reaches into slot round*4+s. Plan d (1..3) re-plants Krampus d slots ahead.
    function _seat(Game storage g, uint256 s, ebool reach, euint8 plan) internal {
        uint256 p = uint256(g.round) * SEATS + s;
        euint8 r = g.slots[p];

        ebool act = FHE.and(g.active[s], reach);
        ebool isK = FHE.lt(r, KRAMPUS_BASE + g.round);
        ebool hitK = FHE.and(act, isK);
        ebool rang = FHE.and(hitK, g.bell[s]);

        (euint8 ev, euint8 haul) = _outcome(g, s, r, act, isK, rang, hitK);
        ebool bell = FHE.and(g.bell[s], FHE.not(rang));
        _replant(g, p, rang, plan);

        FHE.allowThis(act);
        FHE.allowThis(haul);
        FHE.allowThis(bell);
        FHE.allowThis(ev);
        FHE.allowThis(plan);
        g.active[s] = act;
        g.haul[s] = haul;
        g.bell[s] = bell;
        g.events[p] = ev;
        g.plans[p] = plan;

        if (s == 0) {
            address guest = g.guest;
            FHE.allow(act, guest);
            FHE.allow(haul, guest);
            FHE.allow(bell, guest);
            FHE.allow(ev, guest);
            FHE.allow(plan, guest);
        }
    }

    /// @dev Event code and new haul for one draw.
    function _outcome(
        Game storage g,
        uint256 s,
        euint8 r,
        ebool act,
        ebool isK,
        ebool rang,
        ebool hitK
    ) internal returns (euint8 ev, euint8 haul) {
        (euint8 tier, euint8 value) = _gift(r);
        ev = FHE.select(
            act,
            FHE.select(isK, FHE.select(rang, FHE.asEuint8(EV_KRAMPUS_SLIPPED), FHE.asEuint8(EV_KRAMPUS_TOOK)), tier),
            FHE.asEuint8(EV_STAYED)
        );
        euint8 gain = FHE.select(act, FHE.select(isK, FHE.asEuint8(0), value), FHE.asEuint8(FIRE_BONUS));
        ebool took = FHE.and(hitK, FHE.not(rang));
        haul = FHE.add(FHE.select(took, FHE.asEuint8(0), g.haul[s]), gain);
    }

    /// @dev Gift tier (event code) and value in cUSDT for a draw r in 0..15.
    function _gift(euint8 r) internal returns (euint8 tier, euint8 value) {
        ebool isJackpot = FHE.ge(r, BIG_BELOW);
        ebool isBig = FHE.ge(r, SMALL_BELOW);
        ebool isSmall = FHE.ge(r, COAL_BELOW);
        tier = FHE.select(
            isJackpot,
            FHE.asEuint8(EV_JACKPOT),
            FHE.select(isBig, FHE.asEuint8(EV_BIG), FHE.select(isSmall, FHE.asEuint8(EV_SMALL), FHE.asEuint8(EV_COAL)))
        );
        value = FHE.select(
            isJackpot,
            FHE.asEuint8(JACKPOT),
            FHE.select(isBig, FHE.asEuint8(BIG), FHE.select(isSmall, FHE.asEuint8(SMALL), FHE.asEuint8(0)))
        );
    }

    /// @dev Oblivious re-plant: every candidate slot is rewritten, only the planned one becomes Krampus.
    /// When an elf's re-plant lands in the guest's gift of a later round, that round's ambush bit is set.
    function _replant(Game storage g, uint256 p, ebool rang, euint8 plan) internal {
        for (uint256 d = 1; d < SEATS && p + d < SLOTS; d++) {
            ebool hit = FHE.and(rang, FHE.eq(plan, uint8(d)));
            euint8 next = FHE.select(hit, FHE.asEuint8(0), g.slots[p + d]);
            FHE.allowThis(next);
            g.slots[p + d] = next;
            if (p % SEATS != 0 && (p + d) % SEATS == 0) {
                euint8 bit = FHE.select(hit, FHE.asEuint8(uint8(1 << ((p + d) / SEATS))), FHE.asEuint8(0));
                euint8 amb = FHE.or(g.ambush, bit);
                FHE.allowThis(amb);
                g.ambush = amb;
            }
        }
    }

    /// @notice Open the empty sack: pick the winner under encryption, pay the guest's haul
    /// confidentially, and make ONLY the winning seat publicly decryptable.
    function openSack(uint256 id) external {
        Game storage g = _games[id];
        if (g.guest != msg.sender) revert NotYourGame();
        if (g.status != Status.Playing) revert WrongStatus();
        if (g.round < ROUNDS) revert SackNotEmpty();

        // argmax, ties go to the earlier seat (the guest wins ties)
        euint8 winner = FHE.asEuint8(0);
        euint8 best = g.haul[0];
        for (uint256 s = 1; s < SEATS; s++) {
            ebool ahead = FHE.gt(g.haul[s], best);
            best = FHE.select(ahead, g.haul[s], best);
            winner = FHE.select(ahead, FHE.asEuint8(uint8(s)), winner);
        }
        FHE.allowThis(winner);
        FHE.makePubliclyDecryptable(winner);
        g.winner = winner;
        g.status = Status.Opened;
        _recap(g);

        // confidential payout: haul × 1 cUSDT, × WIN_MULTIPLIER if the guest won. The multiplier
        // is selected under FHE from the encrypted winner, so the amount is never in the clear.
        // Only a sack that took a paid slot when it was filled (PAID_GAMES_PER_DAY per guest per day) pays.
        // A duelled sack pays only through the duel prize: the two games share elf gifts and draws, so a
        // partner who plays first (or reveals after a void) could feed a second address what lies ahead.
        // A challenger can't play before a rival accepts (or the dare is cancelled, which makes it a solo game).
        bool paid = g.paid && _duels[id].rival == 0;
        if (paid) {
            euint64 h = FHE.asEuint64(g.haul[0]);
            euint64 amount = FHE.select(FHE.eq(winner, uint8(0)), FHE.mul(h, UNIT * WIN_MULTIPLIER), FHE.mul(h, UNIT));
            FHE.allowTransient(amount, address(token));
            token.confidentialTransfer(msg.sender, amount);
        }

        emit SackOpened(id, msg.sender, FHE.toBytes32(winner), paid);
        _judgeDuel(id);
    }

    /// @dev Private recap for the guest, readable only by them: where Krampus and the jackpot were
    /// hidden, their place at the table (1 + elves strictly ahead), and in which rounds an elf's
    /// bell put Krampus into their gift (ambush bits, recorded by the re-plant itself).
    function _recap(Game storage g) internal {
        euint8 one = FHE.asEuint8(1);
        euint8 zero = FHE.asEuint8(0);
        euint8 rank = one;
        for (uint256 s = 1; s < SEATS; s++) rank = FHE.add(rank, FHE.select(FHE.gt(g.haul[s], g.haul[0]), one, zero));
        euint8 ambush = g.ambush;
        address guest = g.guest;
        FHE.allowThis(rank);
        FHE.allowThis(ambush);
        FHE.allow(rank, guest);
        FHE.allow(ambush, guest);
        FHE.allow(g.trap, guest);
        FHE.allow(g.treat, guest);
        g.rank = rank;
        g.ambush = ambush;
    }

    /// @dev If `id` is half of a duel and the other sack is already open, compare the two hauls
    /// under FHE: 0 = challenger won, 2 = rival won; equal hauls go to Krampus's coin (an FHE random
    /// bit): 1 = tie, coin to the challenger, 3 = tie, coin to the rival. Only this outcome is public.
    function _judgeDuel(uint256 id) internal {
        uint256 cid = challengeOf[id] != 0 ? challengeOf[id] : id;
        Duel storage d = _duels[cid];
        if (d.state != DuelState.Live) return;
        uint256 other = cid == id ? d.rival : cid;
        if (_games[other].status < Status.Opened) return; // the other player is still in the sack
        euint8 a = _games[cid].haul[0];
        euint8 b = _games[d.rival].haul[0];
        euint8 tie = FHE.select(FHE.randEbool(), FHE.asEuint8(DUEL_TIE_CHALLENGER), FHE.asEuint8(DUEL_TIE_RIVAL));
        euint8 res = FHE.select(
            FHE.gt(a, b),
            FHE.asEuint8(DUEL_CHALLENGER_WON),
            FHE.select(FHE.lt(a, b), FHE.asEuint8(DUEL_RIVAL_WON), tie)
        );
        FHE.allowThis(res);
        FHE.makePubliclyDecryptable(res);
        d.result = res;
        d.state = DuelState.Judged;
        emit DuelJudged(cid, FHE.toBytes32(res));
    }

    /// @notice Anyone can submit the KMS proof of a judged duel's outcome. Verified on-chain, once.
    /// The winner (on a tie, the winner of Krampus's coin) gets DUEL_PRIZE cUSDT from the house.
    function settleDuel(uint256 challengeId, uint8 outcome, bytes calldata decryptionProof) external {
        Duel storage d = _duels[challengeId];
        if (d.state != DuelState.Judged) revert WrongStatus();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(d.result);
        FHE.checkSignatures(handles, abi.encode(outcome), decryptionProof);

        d.state = DuelState.Settled; // replay protection
        d.outcome = outcome;
        address winner;
        if (outcome == DUEL_CHALLENGER_WON || outcome == DUEL_TIE_CHALLENGER) winner = _games[challengeId].guest;
        else if (outcome == DUEL_RIVAL_WON || outcome == DUEL_TIE_RIVAL) winner = _games[d.rival].guest;
        if (winner != address(0)) {
            duelWins[winner] += 1;
            _payPrize(winner);
        }
        emit DuelSettled(challengeId, d.rival, outcome, winner);
    }

    /// @dev DUEL_PRIZE cUSDT from the house, at most DUEL_PRIZES_PER_DAY times per address per day.
    function _payPrize(address winner) internal {
        uint256 day = block.timestamp / 1 days;
        if (duelPrizesOn[winner][day] >= DUEL_PRIZES_PER_DAY) return;
        duelPrizesOn[winner][day] += 1;
        euint64 prize = FHE.asEuint64(DUEL_PRIZE * UNIT);
        FHE.allowTransient(prize, address(token));
        token.confidentialTransfer(winner, prize);
    }

    /// @notice Anyone can void a duel that is still not judged DUEL_WINDOW after the rival accepted.
    /// If exactly one side opened their sack and the other side started playing but walked away, the side
    /// that opened wins by forfeit (prize included), so refusing to open a losing sack gains nothing.
    /// If the other side never played a round, the dare is simply called off: no winner, no prize, so
    /// nobody can collect a prize by accepting the dare of a player who is away. Both reveals are unlocked.
    function voidDuel(uint256 challengeId) external {
        Duel storage d = _duels[challengeId];
        if (d.state != DuelState.Live) revert WrongStatus();
        if (block.timestamp < _games[d.rival].startedAt + DUEL_WINDOW) revert TooEarly();
        d.state = DuelState.Void;
        emit DuelVoided(challengeId, d.rival);
        Game storage c = _games[challengeId];
        Game storage r = _games[d.rival];
        bool cOpen = c.status >= Status.Opened;
        bool rOpen = r.status >= Status.Opened;
        if (cOpen != rOpen && (cOpen ? r.round : c.round) > 0) {
            address winner = cOpen ? c.guest : r.guest;
            duelWins[winner] += 1;
            _payPrize(winner);
            emit DuelForfeited(challengeId, winner);
        }
    }

    /// @dev A duel is open from the moment a rival accepts until it is settled or voided.
    function _duelOpen(uint256 id) internal view returns (bool) {
        uint256 cid = challengeOf[id] != 0 ? challengeOf[id] : id;
        Duel storage d = _duels[cid];
        return d.rival != 0 && (d.state == DuelState.Live || d.state == DuelState.Judged);
    }

    /// @notice Anyone can submit the KMS proof of the winning seat. Verified on-chain, once.
    function crown(uint256 id, uint8 winnerSeat, bytes calldata decryptionProof) external {
        Game storage g = _games[id];
        if (g.status != Status.Opened) revert WrongStatus();
        if (winnerSeat >= SEATS) revert BadSeat();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(g.winner);
        FHE.checkSignatures(handles, abi.encode(winnerSeat), decryptionProof);

        g.status = Status.Crowned; // replay protection: a game is crowned once
        g.winnerSeat = winnerSeat;
        if (winnerSeat == 0 && !g.tainted) crowns[g.guest] += 1;
        emit Crowned(id, g.guest, winnerSeat);
    }

    /// @notice Optional, guest only, after the game: make the whole sack history publicly
    /// decryptable (original draws, every event, every bell plan, the elves' hidden stop
    /// thresholds and the final hauls) so anyone can replay it and check every seat's move,
    /// the elves' included. Off by default: a loss leaks nothing unless the guest says so.
    function revealSack(uint256 id) external {
        Game storage g = _games[id];
        if (g.guest != msg.sender) revert NotYourGame();
        if (g.status != Status.Crowned) revert WrongStatus();
        // both duellists play the same sealed sack: nothing is revealed until the duel is settled
        if (_duelOpen(id)) revert DuelPending();
        if (g.sackRevealed) return;
        g.sackRevealed = true;
        // After a voided duel the partner may still be mid-game. Revealing publishes the shared elf gifts
        // and thresholds, so the partner would play with the answers: mark that game so its crown doesn't
        // count (it is a duelled sack, so it is never paid either).
        uint256 partner = challengeOf[id] != 0 ? challengeOf[id] : _duels[id].rival;
        if (partner != 0 && _games[partner].status == Status.Playing) _games[partner].tainted = true;
        for (uint256 i = 0; i < SLOTS; i++) {
            FHE.makePubliclyDecryptable(g.origin[i]);
            FHE.makePubliclyDecryptable(g.events[i]);
            FHE.makePubliclyDecryptable(g.plans[i]);
        }
        for (uint256 s = 0; s < SEATS; s++) {
            FHE.makePubliclyDecryptable(g.haul[s]);
            if (s > 0) FHE.makePubliclyDecryptable(g.threshold[s]);
        }
        FHE.makePubliclyDecryptable(g.trap);
        FHE.makePubliclyDecryptable(g.treat);
        emit SackRevealed(id, msg.sender);
    }

    // ---------------------------------------------------------------- views (handles only)

    function gameInfo(
        uint256 id
    )
        external
        view
        returns (address guest, Status status, uint8 round, uint8 winnerSeat, bool sackRevealed, uint64 startedAt)
    {
        Game storage g = _games[id];
        return (g.guest, g.status, g.round, g.winnerSeat, g.sackRevealed, g.startedAt);
    }

    /// @notice paid: the sack took one of its guest's daily paid slots when it was filled (a duelled sack
    /// still pays only through the duel). tainted: its crown doesn't count (see revealSack).
    function gameFlags(uint256 id) external view returns (bool paid, bool tainted) {
        Game storage g = _games[id];
        return (g.paid, g.tainted);
    }

    /// @notice Handles the guest can user-decrypt: haul, bell, active, whisper, and their own slot events.
    function guestHandles(
        uint256 id
    ) external view returns (euint8 haul, ebool bell, ebool active, euint8 whisper, euint8[4] memory myEvents) {
        Game storage g = _games[id];
        for (uint256 r = 0; r < ROUNDS; r++) myEvents[r] = g.events[r * SEATS];
        return (g.haul[0], g.bell[0], g.active[0], g.whisper, myEvents);
    }

    /// @notice Duel status for a challenger's game id (rival = 0 while nobody has accepted).
    function duelInfo(
        uint256 challengeId
    ) external view returns (uint256 rival, DuelState state, uint8 outcome, euint8 result) {
        Duel storage d = _duels[challengeId];
        return (d.rival, d.state, d.outcome, d.result);
    }

    /// @notice Hiding places and private recap of a game: trap and treat rounds (guest after openSack,
    /// everyone after revealSack), rank and ambush bits (guest after openSack).
    function recapHandles(
        uint256 id
    ) external view returns (euint8 trap, euint8 treat, euint8 rank, euint8 ambush) {
        Game storage g = _games[id];
        return (g.trap, g.treat, g.rank, g.ambush);
    }

    /// @notice The hiding places a challenger sealed for the rival's copy (the challenger can always
    /// decrypt them; the rival from their own openSack on, through the rival game's recapHandles).
    function dareHandles(uint256 challengeId) external view returns (euint8 trap, euint8 treat) {
        Duel storage d = _duels[challengeId];
        return (d.trap, d.treat);
    }

    function winnerHandle(uint256 id) external view returns (euint8) {
        return _games[id].winner;
    }

    /// @notice Every history handle, for the verify page (decryptable only after revealSack).
    function historyHandles(
        uint256 id
    ) external view returns (euint8[16] memory origin, euint8[16] memory events, euint8[16] memory plans) {
        Game storage g = _games[id];
        return (g.origin, g.events, g.plans);
    }

    /// @notice Elf stop thresholds (seat 0 is unused) and final hauls, decryptable only after revealSack.
    function seatHandles(uint256 id) external view returns (euint8[4] memory threshold, euint8[4] memory haul) {
        Game storage g = _games[id];
        return (g.threshold, g.haul);
    }
}
