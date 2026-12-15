// Hand-drawn SVG art for the table, in the night palette (twilight blue, snow pink, window gold, sleigh red).
// No external assets. Gradients live once in <ArtDefs /> (rendered by the root layout) and are shared by id.

type P = { size?: number; className?: string };

const G = {
  gold: "url(#ks-gold)",
  red: "url(#ks-red)",
  blue: "url(#ks-blue)",
  lilac: "url(#ks-lilac)",
  peach: "url(#ks-peach)",
  pine: "url(#ks-pine)",
  plum: "url(#ks-plum)",
  coal: "url(#ks-coal)",
  cream: "url(#ks-cream)",
  rose: "url(#ks-rose)",
  glow: "url(#ks-glow)",
  ember: "url(#ks-ember)",
};
const INK = "#101c40";
const SHADE = "#060e28";

/** Shared gradients. Zero-sized, not display:none, so every icon on the page can reference them. */
export function ArtDefs() {
  const lin = (id: string, a: string, b: string) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
  );
  return (
    <svg width="0" height="0" aria-hidden focusable="false" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      <defs>
        {lin("ks-gold", "#ffe9b5", "#ffb84d")}
        {lin("ks-red", "#d5545f", "#a8323a")}
        {lin("ks-blue", "#9db8f5", "#4f74c4")}
        {lin("ks-lilac", "#d3bdee", "#8f7aa8")}
        {lin("ks-peach", "#fbdcd0", "#e9a79a")}
        {lin("ks-pine", "#86d6c2", "#3f8f86")}
        {lin("ks-plum", "#5b3a70", "#2a1b3d")}
        {lin("ks-coal", "#56608c", "#232846")}
        {lin("ks-cream", "#fff6ea", "#f0c6c0")}
        {lin("ks-rose", "#ffb3bd", "#c8414b")}
        <radialGradient id="ks-glow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffd27a" stopOpacity=".7" /><stop offset=".45" stopColor="#ffb84d" stopOpacity=".22" /><stop offset="1" stopColor="#ffb84d" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ks-ember" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#e0606a" stopOpacity=".55" /><stop offset="1" stopColor="#c8414b" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

// The game passes wrapping colours as hex; they map onto the palette's four wrapping papers.
const WRAP: Record<string, string> = { "#b3261e": G.red, "#1f6f43": G.pine, "#6b4fa0": G.lilac, "#c2722d": G.peach };
const wrap = (c: string) => WRAP[c.toLowerCase()] ?? c;

/** A wrapped gift, still sealed. */
export function Gift({ size = 44, color = "#b3261e", ribbon, className }: P & { color?: string; ribbon?: string }) {
  const paper = wrap(color), tie = ribbon ?? G.gold;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <ellipse cx="24" cy="43.2" rx="15" ry="2" fill={SHADE} opacity=".3" />
      <rect x="8" y="19" width="32" height="23" rx="4.5" fill={paper} />
      <rect x="8" y="21" width="32" height="5" fill={SHADE} opacity=".16" />
      <rect x="5.5" y="13" width="37" height="9" rx="3.5" fill={paper} />
      <rect x="7.5" y="14.2" width="33" height="2.2" rx="1.1" fill="#fff" opacity=".28" />
      <rect x="21" y="13" width="6" height="29" fill={tie} />
      <path d="M24 13.4C20.4 6.2 10.6 5.4 11.4 10c.6 3.3 8 3.9 12.6 3.4zM24 13.4c3.6-7.2 13.4-8 12.6-3.4-.6 3.3-8 3.9-12.6 3.4z" fill={tie} />
      <circle cx="24" cy="13" r="2.5" fill="#ffb84d" />
    </svg>
  );
}

/** A gift that was opened in secret: the lid is off, what was inside stays sealed. */
export function OpenGift({ size = 44, color = "#b3261e", className }: P & { color?: string }) {
  const paper = wrap(color);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <ellipse cx="24" cy="43.2" rx="15" ry="2" fill={SHADE} opacity=".3" />
      <rect x="8" y="23" width="32" height="19" rx="4.5" fill={paper} opacity=".72" />
      <path d="M8 29v-1.5A4.5 4.5 0 0112.5 23h23a4.5 4.5 0 014.5 4.5V29z" fill={SHADE} opacity=".5" />
      <rect x="21" y="29" width="6" height="13" fill={G.gold} opacity=".8" />
      <g transform="rotate(-17 22 12)">
        <rect x="4" y="7.5" width="37" height="8.5" rx="3.5" fill={paper} />
        <rect x="6" y="8.7" width="33" height="2" rx="1" fill="#fff" opacity=".28" />
        <rect x="19.5" y="7.5" width="6" height="8.5" fill={G.gold} />
      </g>
    </svg>
  );
}

/** Coal, worth 0: a dark faceted lump. */
export function Coal({ size = 40, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <ellipse cx="25" cy="42.5" rx="14" ry="2" fill={SHADE} opacity=".3" />
      <path d="M8.5 32.5L14 18.5 25.5 12 37.5 17 41.5 30 34 40.5 17.5 41.5z" fill={G.coal} stroke="#aab4e2" strokeOpacity=".7" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M14 18.5L25.5 12 28.5 22.5 19 27z" fill="#8791c4" opacity=".55" />
      <path d="M28.5 22.5L37.5 17 41.5 30 31 32z" fill="#3b4268" opacity=".9" />
      <path d="M19 27l9.5-4.5L31 32l3 8.5-16.5 1z" fill="#181c36" opacity=".55" />
      <path d="M16.5 20.5l7-4" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const NUM = { fontFamily: "var(--font-body), system-ui, sans-serif", fontWeight: 700 } as const;

/** What a gift was worth. Each value has its own shape and colour so the board reads at a glance:
 *  small (+2) is a round blue bauble, big (+5) a rose gem, the jackpot (+15) a glowing gold star. */
export function Coins({ size = 40, n = 1, className }: P & { n?: number }) {
  if (n >= 5) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
        <circle cx="24" cy="24.5" r="23.5" fill={G.glow} />
        <path d="M24 5.5L30.17 17.01 43.02 19.32 33.99 28.74 35.76 41.68 24 36 12.24 41.68 14.01 28.74 4.98 19.32 17.83 17.01z" fill={G.gold} stroke="#fff3cf" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 9.5l4.2 8.3-8.4 0z" fill="#fff" opacity=".35" />
        <text x="24" y="30.2" textAnchor="middle" fontSize="12.5" fill={INK} style={NUM}>15</text>
      </svg>
    );
  }
  if (n >= 3) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
        <ellipse cx="24" cy="43.5" rx="11" ry="1.8" fill={SHADE} opacity=".3" />
        <path d="M14.5 8h19L43 19.5 24 42 5 19.5z" fill={G.rose} stroke="#ffd9de" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M14.5 8L5 19.5h38L33.5 8z" fill="#fff" opacity=".26" />
        <path d="M5 19.5L24 42 16 19.5zM43 19.5L24 42l8-22.5z" fill={SHADE} opacity=".16" />
        <text x="24" y="31.5" textAnchor="middle" fontSize="15" fill="#fff" style={NUM}>5</text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <ellipse cx="24" cy="43.8" rx="10" ry="1.7" fill={SHADE} opacity=".3" />
      <circle cx="24" cy="6.2" r="2.6" fill="none" stroke="#ffd27a" strokeWidth="1.7" />
      <rect x="20" y="8.5" width="8" height="5.5" rx="1.8" fill={G.gold} />
      <circle cx="24" cy="27.5" r="14.5" fill={G.blue} stroke="#dbe6ff" strokeWidth="1.3" />
      <path d="M13.8 24.5a11 11 0 017.4-7.7" stroke="#fff" strokeOpacity=".65" strokeWidth="2" fill="none" strokeLinecap="round" />
      <text x="24" y="33" textAnchor="middle" fontSize="15" fill="#fff" style={NUM}>2</text>
    </svg>
  );
}

export function Krampus({ size = 56, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="35" r="31" fill={G.ember} />
      <path d="M21 25C9.5 21 5.5 10 11.5 2.5c.8 8 5.5 13 14.5 16zM43 25c11.5-4 15.5-15 9.5-22.5-.8 8-5.5 13-14.5 16z" fill={G.cream} />
      <path d="M11.8 8.5c2.3 1.2 4.2 1 5.8-.2M13.8 13.5c2.3.9 4.3.5 5.8-.9M52.2 8.5c-2.3 1.2-4.2 1-5.8-.2M50.2 13.5c-2.3.9-4.3.5-5.8-.9" stroke="#c99bb8" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M14 30l-9-3.5L11.5 38zM50 30l9-3.5L52.5 38z" fill="#4a2f5c" stroke="#b79bd0" strokeOpacity=".6" strokeWidth="1" strokeLinejoin="round" />
      <path d="M32 13.5c-11.5 0-20 7.8-20 19 0 12.7 8.8 23.3 20 27.5 11.2-4.2 20-14.8 20-27.5 0-11.2-8.5-19-20-19z" fill={G.plum} stroke="#b79bd0" strokeOpacity=".65" strokeWidth="1.2" />
      <path d="M32 29.5c-6 0-11 4.3-11 11.3 0 7.4 5.6 13.2 11 15.7 5.4-2.5 11-8.3 11-15.7 0-7-5-11.3-11-11.3z" fill="#7a5590" opacity=".42" />
      <path d="M18.5 30.5l11 4-9.3 3.3zM45.5 30.5l-11 4 9.3 3.3z" fill={G.gold} />
      <circle cx="24.3" cy="34.6" r="1.3" fill="#2a1b3d" />
      <circle cx="39.7" cy="34.6" r="1.3" fill="#2a1b3d" />
      <path d="M29.8 40.5h4.4L32 43.3z" fill="#2a1b3d" />
      <path d="M22.5 45.5c4.2 3.6 14.8 3.6 19 0l-2.7 5.7c-3.7 2-9.9 2-13.6 0z" fill="#7d222b" />
      <path d="M25.8 46.9l1.7 3.3 1.7-2.7zM38.2 46.9l-1.7 3.3-1.7-2.7z" fill="#fff6ea" />
      <path d="M29.8 50.3c0 5 .6 8.9 2.2 12 1.6-3.1 2.2-7 2.2-12z" fill={G.red} />
    </svg>
  );
}

export function Bell({ size = 28, rung = false, className }: P & { rung?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <g opacity={rung ? 0.38 : 1}>
        <path d="M13 5.2a3 3 0 016 0" stroke="#ffb84d" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M16 4.5c-5.6 0-8.8 4.6-8.8 10.5v4.6L4.3 23.3a.9.9 0 00.7 1.5h22a.9.9 0 00.7-1.5l-2.9-3.7V15c0-5.9-3.2-10.5-8.8-10.5z" fill={G.gold} />
        <path d="M10 14.5c.2-3.6 1.7-6.3 4.3-7.3" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <path d="M6 21.8h20" stroke="#e0922e" strokeOpacity=".7" strokeWidth="1.2" />
        <circle cx="16" cy="27.2" r="2.6" fill="#ffb84d" />
      </g>
      {rung && <path d="M5 5l22 22" stroke="#fff" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

export function Fire({ size = 40, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="27" r="22" fill={G.glow} opacity=".8" />
      <path d="M24.5 5c1.3 7.6 11.5 11.8 11.5 22.8A12 12 0 0124 39.5a12 12 0 01-12-11.7c0-5.8 3.9-8.8 4.9-13.6 1.8 3.7 3.6 4.9 4.9 5.7.9-5.5-.6-10.4 2.7-14.9z" fill="#f08a4b" />
      <path d="M24.5 5c1.3 7.6 11.5 11.8 11.5 22.8A12 12 0 0124 39.5c4-2.5 5.5-6.5 4.5-11.5-1-5-4.5-8.5-4-23z" fill="#e0606a" opacity=".5" />
      <path d="M24.2 20.5c.9 4.7 6.6 6.7 6.6 12.2a6.8 6.8 0 01-13.6 0c0-3.7 2.8-5.7 3.8-8.5.9 1.9 1.9 2.7 2.8 2.8.1-2.6-.6-4.6.4-6.5z" fill={G.gold} />
      <path d="M8.5 43.5l31-5M8.5 38.5l31 5" stroke="#7a5590" strokeWidth="4" strokeLinecap="round" />
      <path d="M9.5 43.3l6-1M9.5 38.7l6 1" stroke="#b79bd0" strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}

const ELF_HATS = [G.pine, G.red, G.lilac];
const ELF_TRIM = ["#3f8f86", "#a8323a", "#8f7aa8"];
export function Elf({ size = 64, hat = 0, className }: P & { hat?: number }) {
  const h = ELF_HATS[hat % 3];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M12.5 41.5L4 33.5l10.5 2.3zM51.5 41.5l8.5-8-10.5 2.3z" fill="#efb9a4" />
      <circle cx="32" cy="42.5" r="15.5" fill={G.peach} />
      <path d="M16.5 31C18 16 29.5 5.5 46.5 7.5 41 11.5 46 22 47.5 31z" fill={h} />
      <path d="M22 24c2.5-8 8.5-13.5 17-15" stroke="#fff" strokeOpacity=".3" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="48" cy="8" r="4.3" fill="#fff" />
      <rect x="13.5" y="27.5" width="37" height="7" rx="3.5" fill="#fff" />
      <rect x="13.5" y="32" width="37" height="2.5" rx="1.25" fill="#c9d3ea" opacity=".7" />
      <circle cx="26" cy="42.5" r="2" fill={INK} />
      <circle cx="38" cy="42.5" r="2" fill={INK} />
      <circle cx="22.3" cy="48" r="3" fill="#e0606a" opacity=".42" />
      <circle cx="41.7" cy="48" r="3" fill="#e0606a" opacity=".42" />
      <path d="M27.5 50c2.7 2.4 6.3 2.4 9 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M20.5 56.5c7 4.5 16 4.5 23 0" stroke={ELF_TRIM[hat % 3]} strokeWidth="4.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Guest({ size = 64, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="7" r="4.5" fill="#fff" />
      <path d="M14.5 31C14.5 18.5 22 10 32 10s17.5 8.5 17.5 21z" fill={G.blue} />
      <path d="M20 24c1.5-6 5.5-9.5 11-10.5" stroke="#fff" strokeOpacity=".4" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="11" y="26.5" width="42" height="8" rx="4" fill={G.gold} />
      <circle cx="32" cy="43" r="15.5" fill={G.peach} />
      <circle cx="26" cy="42.5" r="2" fill={INK} />
      <circle cx="38" cy="42.5" r="2" fill={INK} />
      <circle cx="22.3" cy="48" r="3" fill="#e0606a" opacity=".38" />
      <circle cx="41.7" cy="48" r="3" fill="#e0606a" opacity=".38" />
      <path d="M27.5 50c2.7 2.2 6.3 2.2 9 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M16.5 57.5c8-5 23-5 31 0" stroke="url(#ks-red)" strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <path d="M43.5 56.5l3 6" stroke="#a8323a" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** The sack: sleigh red, tied with a gold cord. */
export function Sack({ size = 120, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden>
      <ellipse cx="60" cy="112" rx="40" ry="4.5" fill={SHADE} opacity=".3" />
      <path d="M40 32C26 46 15 63 15 82c0 21 19 30 45 30s45-9 45-30c0-19-11-36-25-50z" fill={G.red} />
      <path d="M40 32C26 46 15 63 15 82c0 12 6 20 16 25-6-7-8-15-7-25 1-17 9-33 22-47z" fill="#fff" opacity=".16" />
      <path d="M80 32c14 14 25 31 25 50 0 12-6 20-16 25 7-8 9-17 8-27-2-17-9-32-21-46z" fill={SHADE} opacity=".2" />
      <path d="M38 22c7 7 37 7 44 0 3 4 2 9-2 13-10 4-30 4-40 0-4-4-5-9-2-13z" fill="#8e2a33" />
      <path d="M39 31c11 5 31 5 42 0" stroke={G.gold} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M70 34c5 4 7 10 5 16M70 34c-1 6 1 11 6 15" stroke="#ffb84d" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M38 74c12 7 32 7 44 0" stroke={SHADE} strokeOpacity=".28" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Crown({ size = 36, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M7 35.5L4.5 14 15.5 23 24 8.5 32.5 23 43.5 14 41 35.5z" fill={G.gold} stroke="#fff3cf" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="7" y="35.5" width="34" height="6" rx="2.2" fill="#ffb84d" />
      <circle cx="24" cy="27" r="3.2" fill={G.red} />
      <circle cx="13.5" cy="29.5" r="1.8" fill="#fff" opacity=".85" />
      <circle cx="34.5" cy="29.5" r="1.8" fill="#fff" opacity=".85" />
      <circle cx="4.5" cy="14" r="2" fill="#fff3cf" />
      <circle cx="24" cy="8.5" r="2" fill="#fff3cf" />
      <circle cx="43.5" cy="14" r="2" fill="#fff3cf" />
    </svg>
  );
}

export function Lock({ size = 14, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <rect x="3" y="7" width="10" height="8" rx="2" fill="currentColor" />
      <path d="M5.2 7V5a2.8 2.8 0 015.6 0v2" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** A small red sleigh carrying the sack: the one warm red thing in the night sky. */
export function Sleigh({ size = 120, className }: P) {
  return (
    <svg width={size} height={(size * 76) / 120} viewBox="0 0 120 76" className={className} aria-hidden>
      <path d="M12 66h82c12 0 17-9 11-17" stroke={G.gold} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path d="M34 66V54M78 66V54" stroke="#ffb84d" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M32 39c-7-8-4-21 6-24 3-1 6-1 8-2.5 2 1.5 5 1.5 8 2.5 10 3 13 16 6 24z" fill={G.cream} />
      <path d="M41 6.5c3 2 7 2 10 0l-2 7.5h-6z" fill="#f0c6c0" />
      <path d="M42 14c2.5 1 5.5 1 8 0" stroke="#ffb84d" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M36 22c-2 5-2 10 0 15" stroke="#fff" strokeOpacity=".6" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M18 54V27c0-7 8-9 12-3l6 14h37c8 0 12-7 14-18 9 5 13 19 6 28-2 4-6 6-10 6z" fill={G.red} />
      <path d="M18 54V27c0-7 8-9 12-3l2 5c-4-3-9-1-9 4v21z" fill="#fff" opacity=".2" />
      <path d="M22 47h60" stroke={G.gold} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
