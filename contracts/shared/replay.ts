// Pure TypeScript replay of a Krampus Sack game, used by the tests and the verify page.
// Given the public history (original draws, every slot's event and bell plan), it re-runs the
// rules in the clear and checks that every on-chain event matches. Mirrors KrampusSack.sol.

export const SEATS = 4;
export const ROUNDS = 4;
export const SLOTS = 16;
export const EV = { COAL: 0, SMALL: 1, BIG: 2, JACKPOT: 3, KRAMPUS_SLIPPED: 4, KRAMPUS_TOOK: 5, STAYED: 6 } as const;
export const EVENT_NAMES = ["coal", "small gift", "big gift", "jackpot", "Krampus (bell rang)", "Krampus took the sack", "stayed by the fire"];
const VALUE = [0, 2, 5, 15];

export function tierOf(r: number): number {
  if (r >= 15) return EV.JACKPOT;
  if (r >= 11) return EV.BIG;
  if (r >= 6) return EV.SMALL;
  return EV.COAL;
}

export type ReplayStep = { slot: number; round: number; seat: number; draw: number; event: number; expected: number; haulAfter: number; replantedInto?: number };
export type ReplayResult = {
  ok: boolean;
  steps: ReplayStep[];
  hauls: number[];
  winner: number;
  mismatches: number[];
  elvesChecked: boolean; // elf moves were re-derived from their revealed thresholds
  haulMismatches: number[]; // seats whose replayed haul differs from the revealed final haul
  planMismatches: number[]; // elf slots whose bell plan breaks the aim-at-the-leader rule
  ambush: number; // bit r: an elf's bell put Krampus into the guest's round-r gift (mirrors the v7 recap)
};

/// Rules version: v7 elves also keep reaching while behind the leader ("chase"); v6 and earlier did not.
export type ReplayOptions = { chase?: boolean };

/// argmax of hauls[from..3], ties to the earlier seat (mirrors KrampusSack._leader)
export function leaderOf(hauls: number[], from: number): number {
  let w = from;
  for (let s = from + 1; s < SEATS; s++) if (hauls[s] > hauls[w]) w = s;
  return w;
}

/// The elves' target: argmax of all four hauls, ties to the LATER seat (mirrors KrampusSack._target),
/// so the guest is the target only when strictly ahead of every elf.
export function targetOf(hauls: number[]): number {
  let w = SEATS - 1;
  for (let s = SEATS - 2; s >= 0; s--) if (hauls[s] > hauls[w]) w = s;
  return w;
}

/// `thresholds` (seats 1..3) and `finalHauls` are optional: when given, every elf's reach/stay is
/// re-derived from its hidden threshold instead of being read from the events, and the replayed
/// hauls must equal the hauls the contract held.
export function replay(origin: number[], events: number[], plans: number[], thresholds?: number[], finalHauls?: number[], opts: ReplayOptions = {}): ReplayResult {
  const chase = opts.chase ?? true;
  const slots = origin.slice();
  const haul = [0, 0, 0, 0];
  const active = [true, true, true, true];
  const bell = [true, true, true, true];
  const steps: ReplayStep[] = [];
  const mismatches: number[] = [];
  const planMismatches: number[] = []; // elf bell plans that don't follow the aim-at-the-leader rule
  let elfTarget = 0;
  let best = 0; // the top haul after the guest's draw (v7 elves chase it)
  let ambush = 0;
  for (let round = 0; round < ROUNDS; round++) {
    for (let seat = 0; seat < SEATS; seat++) {
      const p = round * SEATS + seat;
      const r = slots[p];
      if (seat === 1) {
        elfTarget = targetOf(haul); // elves aim at the leader after the guest's draw
        best = Math.max(...haul);
      }
      // The guest's reach is their own choice, read from the event (a stay shows EV.STAYED and is
      // permanent). An elf reaches while its haul is below its threshold (v7: or below the leader's
      // haul), when that is known.
      const reach = seat > 0 && thresholds ? haul[seat] < thresholds[seat] || (chase && haul[seat] < best) : events[p] !== EV.STAYED;
      const act = active[seat] && reach;
      active[seat] = act;
      if (seat > 0 && thresholds) {
        const d = (elfTarget + SEATS - seat) % SEATS;
        if (plans[p] !== (d === 0 ? 4 : d)) planMismatches.push(p);
      }
      const isK = r < 2 + round;
      let expected: number;
      let replantedInto: number | undefined;
      if (!act) {
        expected = EV.STAYED;
        haul[seat] += 1;
      } else if (isK) {
        if (bell[seat]) {
          expected = EV.KRAMPUS_SLIPPED;
          bell[seat] = false;
          const d = plans[p];
          if (d >= 1 && d <= 3 && p + d < SLOTS) {
            slots[p + d] = 0;
            replantedInto = p + d;
            if (seat > 0 && (p + d) % SEATS === 0) ambush |= 1 << ((p + d) / SEATS);
          }
        } else {
          expected = EV.KRAMPUS_TOOK;
          haul[seat] = 0;
        }
      } else {
        expected = tierOf(r);
        haul[seat] += VALUE[expected];
      }
      if (expected !== events[p]) mismatches.push(p);
      steps.push({ slot: p, round, seat, draw: r, event: events[p], expected, haulAfter: haul[seat], replantedInto });
    }
  }
  const winner = leaderOf(haul, 0);
  const haulMismatches = finalHauls ? haul.map((h, s) => (h === finalHauls[s] ? -1 : s)).filter((s) => s >= 0) : [];
  return {
    ok: mismatches.length === 0 && haulMismatches.length === 0 && planMismatches.length === 0,
    steps, hauls: haul, winner, mismatches, elvesChecked: !!thresholds, haulMismatches, planMismatches, ambush,
  };
}

/** Hiding places (v6): the guest's gift in round `trap` must be Krampus (drawn as 0) and in round `treat`
 *  the jackpot (15); trap and treat are distinct rounds 0..3. `origin` is the 16 original draws. */
export function checkLayout(origin: number[], trap: number, treat: number): boolean {
  return trap >= 0 && trap < 4 && treat >= 0 && treat < 4 && trap !== treat && origin[4 * trap] === 0 && origin[4 * treat] === 15;
}
