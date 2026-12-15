// Tiny synthesized sound effects (WebAudio, no asset files). Muted state persists in localStorage.
let ctx: AudioContext | null = null;
const KEY = "ks-muted";

export const isMuted = () => typeof window !== "undefined" && localStorage.getItem(KEY) === "1";
export function setMuted(m: boolean) { localStorage.setItem(KEY, m ? "1" : "0"); }

function ac(): AudioContext | null {
  if (typeof window === "undefined" || isMuted()) return null;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(a: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.18, toFreq?: number) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, a.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

/** Bell: two bright partials ringing out. */
export function bell() { const a = ac(); if (!a) return; for (const [f, t] of [[1318.5, 0], [1760, 0], [1318.5, 0.28], [1760, 0.28]] as const) tone(a, f, t, 0.9, "sine", 0.12); tone(a, 2637, 0, 0.4, "sine", 0.04); }
/** Krampus: a low growl sliding down. */
export function krampus() { const a = ac(); if (!a) return; tone(a, 140, 0, 0.7, "sawtooth", 0.16, 55); tone(a, 146, 0.02, 0.7, "square", 0.06, 50); }
/** Jackpot: a rising arpeggio. */
export function jackpot() { const a = ac(); if (!a) return; [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(a, f, i * 0.09, 0.45, "triangle", 0.14)); }
/** A gift: two quick notes (higher for a big gift). */
export function gift(big = false) { const a = ac(); if (!a) return; tone(a, big ? 784 : 659, 0, 0.18, "triangle", 0.14); tone(a, big ? 1175 : 880, 0.1, 0.25, "triangle", 0.14); }
/** Coal: a dull thud. */
export function coal() { const a = ac(); if (!a) return; tone(a, 90, 0, 0.25, "sine", 0.22, 60); }
/** Staying by the fire: a soft low hum. */
export function fire() { const a = ac(); if (!a) return; tone(a, 220, 0, 0.5, "sine", 0.07); tone(a, 277, 0.05, 0.5, "sine", 0.05); }
/** The crown: a short fanfare. */
export function fanfare() { const a = ac(); if (!a) return; [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.36]].forEach(([f, t]) => tone(a, f, t, 0.5, "square", 0.07)); }
/** Losing the night: two falling notes. */
export function sad() { const a = ac(); if (!a) return; tone(a, 392, 0, 0.3, "triangle", 0.12); tone(a, 330, 0.25, 0.5, "triangle", 0.12, 294); }

/** Sound for a decrypted slot event (codes from shared/replay.ts EV). */
export function forEvent(ev: number | null | undefined) {
  if (ev === 0) coal();
  else if (ev === 1) gift();
  else if (ev === 2) gift(true);
  else if (ev === 3) jackpot();
  else if (ev === 4) { krampus(); setTimeout(bell, 350); }
  else if (ev === 5) krampus();
  else if (ev === 6) fire();
}
