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
/// They read the encrypted hauls and aim Krampus at whoever leads, so a hidden lead is a target.
/// When the sack is empty, an encrypted argmax picks the biggest haul. Only the winning seat
/// is made public. The guest's haul is paid as a confidential cUSDT (ERC-7984) transfer, tripled
/// if the guest won: the multiplier is chosen under encryption, so the amount never leaks.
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
    }

    IERC7984 public immutable token;
    uint256 public gameCount;
    mapping(uint256 => Game) private _games;
    mapping(address => uint256) public lastGameOf;
    mapping(address => uint256) public crowns;
    mapping(address => uint256) public gamesPlayed;
    mapping(address => mapping(uint256 => uint8)) public paidGamesOn; // guest => day => count

    event GameStarted(uint256 indexed id, address indexed guest);
    event RoundPlayed(uint256 indexed id, address indexed guest, uint8 round);
    event SackOpened(uint256 indexed id, address indexed guest, bytes32 winnerHandle, bool paid);
    event Crowned(uint256 indexed id, address indexed guest, uint8 winnerSeat);
    event SackRevealed(uint256 indexed id, address indexed guest);

    error NotYourGame();
    error WrongStatus();
    error SackNotEmpty();
    error SackEmpty();
    error BadSeat();

    constructor(IERC7984 token_) {
        token = token_;
    }

    // ---------------------------------------------------------------- game flow

    /// @notice Fill a new sack for msg.sender. 16 gifts + 3 elf temperaments are drawn on-chain.
    function newGame() external returns (uint256 id) {
        id = ++gameCount;
        Game storage g = _games[id];
        g.guest = msg.sender;
        g.status = Status.Playing;
        g.startedAt = uint64(block.timestamp);

        for (uint256 i = 0; i < SLOTS; i++) {
            euint8 r = FHE.randEuint8(16); // power-of-two bound: unbiased 0..15
            FHE.allowThis(r);
            g.slots[i] = r;
            g.origin[i] = r;
        }
        euint8 zero = FHE.asEuint8(0);
        ebool yes = FHE.asEbool(true);
        FHE.allowThis(zero);
        FHE.allowThis(yes);
        for (uint256 s = 0; s < SEATS; s++) {
            g.haul[s] = zero;
            g.active[s] = yes;
            g.bell[s] = yes;
            if (s > 0) {
                // each elf stops once its haul reaches 6..13 (hidden)
                euint8 t = FHE.add(FHE.randEuint8(8), 6);
                FHE.allowThis(t);
                g.threshold[s] = t;
            }
        }
        FHE.allow(zero, msg.sender);
        FHE.allow(yes, msg.sender);

        lastGameOf[msg.sender] = id;
        gamesPlayed[msg.sender] += 1;
        emit GameStarted(id, msg.sender);
    }

    /// @notice Play one round. `reachIn` = reach (true) or stay (false); `planIn` = which elf (1..3)
    /// gets Krampus if you pull him while holding your bell. Any other value means "keep him out".
    /// The guest and the three elves all draw inside this single transaction.
    function playRound(uint256 id, externalEbool reachIn, externalEuint8 planIn, bytes calldata proof) external {
        Game storage g = _games[id];
        if (g.guest != msg.sender) revert NotYourGame();
        if (g.status != Status.Playing) revert WrongStatus();
        if (g.round >= ROUNDS) revert SackEmpty();

        ebool reach = FHE.fromExternal(reachIn, proof);
        euint8 plan = FHE.fromExternal(planIn, proof);
        _seat(g, 0, reach, plan);

        // The elves gang up on whoever leads after the guest's draw (ties go to the guest). They
        // read the encrypted hauls, so a guest who is quietly ahead becomes the target without
        // anyone, the guest included, seeing the hauls. An elf aims Krampus at the leader's next
        // slot (d seats ahead); the leading elf itself throws him out (plan 4).
        euint8 target = _leader(g, 0);
        for (uint256 s = 1; s < SEATS; s++) {
            ebool elfReach = FHE.lt(g.haul[s], g.threshold[s]);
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
    function _replant(Game storage g, uint256 p, ebool rang, euint8 plan) internal {
        for (uint256 d = 1; d < SEATS && p + d < SLOTS; d++) {
            euint8 next = FHE.select(FHE.and(rang, FHE.eq(plan, uint8(d))), FHE.asEuint8(0), g.slots[p + d]);
            FHE.allowThis(next);
            g.slots[p + d] = next;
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

        // confidential payout: haul × 1 cUSDT, × WIN_MULTIPLIER if the guest won. The multiplier
        // is selected under FHE from the encrypted winner, so the amount is never in the clear.
        // Capped at PAID_GAMES_PER_DAY games per guest per day.
        uint256 day = block.timestamp / 1 days;
        bool paid = paidGamesOn[msg.sender][day] < PAID_GAMES_PER_DAY;
        if (paid) {
            paidGamesOn[msg.sender][day] += 1;
            euint64 rate = FHE.select(FHE.eq(winner, uint8(0)), FHE.asEuint64(UNIT * WIN_MULTIPLIER), FHE.asEuint64(UNIT));
            euint64 amount = FHE.mul(FHE.asEuint64(g.haul[0]), rate);
            FHE.allowThis(amount);
            FHE.allowTransient(amount, address(token));
            token.confidentialTransfer(msg.sender, amount);
        }

        emit SackOpened(id, msg.sender, FHE.toBytes32(winner), paid);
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
        if (winnerSeat == 0) crowns[g.guest] += 1;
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
        if (g.sackRevealed) return;
        g.sackRevealed = true;
        for (uint256 i = 0; i < SLOTS; i++) {
            FHE.makePubliclyDecryptable(g.origin[i]);
            FHE.makePubliclyDecryptable(g.events[i]);
            FHE.makePubliclyDecryptable(g.plans[i]);
        }
        for (uint256 s = 0; s < SEATS; s++) {
            FHE.makePubliclyDecryptable(g.haul[s]);
            if (s > 0) FHE.makePubliclyDecryptable(g.threshold[s]);
        }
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

    /// @notice Handles the guest can user-decrypt: haul, bell, active, whisper, and their own slot events.
    function guestHandles(
        uint256 id
    ) external view returns (euint8 haul, ebool bell, ebool active, euint8 whisper, euint8[4] memory myEvents) {
        Game storage g = _games[id];
        for (uint256 r = 0; r < ROUNDS; r++) myEvents[r] = g.events[r * SEATS];
        return (g.haul[0], g.bell[0], g.active[0], g.whisper, myEvents);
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
