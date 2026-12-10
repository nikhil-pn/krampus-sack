// Hand-drawn-style SVG art for the table. No external assets.

type P = { size?: number; className?: string };

export function Gift({ size = 44, color = "#b3261e", ribbon = "#e8c26b", className }: P & { color?: string; ribbon?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="6" y="18" width="36" height="24" rx="3" fill={color} />
      <rect x="4" y="12" width="40" height="9" rx="2.5" fill={color} style={{ filter: "brightness(1.15)" }} />
      <rect x="21" y="12" width="6" height="30" fill={ribbon} />
      <rect x="6" y="27" width="36" height="5" fill={ribbon} opacity=".55" />
      <path d="M24 12c-4-7-13-7-12-2 1 4 9 3 12 2zm0 0c4-7 13-7 12-2-1 4-9 3-12 2z" fill={ribbon} />
    </svg>
  );
}

export function OpenGift({ size = 44, color = "#b3261e", className }: P & { color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="6" y="22" width="36" height="20" rx="3" fill={color} style={{ filter: "brightness(.85)" }} />
      <rect x="21" y="22" width="6" height="20" fill="#e8c26b" />
      <rect x="2" y="8" width="40" height="8" rx="2.5" fill={color} transform="rotate(-18 22 12)" />
    </svg>
  );
}

export function Coal({ size = 40, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M8 34l6-14 10-5 12 4 5 12-6 8-15 2z" fill="#2a2a2e" />
      <path d="M14 20l10-5 4 8-9 4z" fill="#45454d" />
      <path d="M28 23l8-4 5 12-9 2z" fill="#38383f" />
    </svg>
  );
}

export function Coins({ size = 40, n = 1, className }: P & { n?: number }) {
  const stack = Array.from({ length: Math.min(n, 5) });
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      {stack.map((_, i) => (
        <g key={i} transform={`translate(${(i % 2) * 6} ${-i * 5})`}>
          <ellipse cx="20" cy="38" rx="13" ry="5" fill="#a8801f" />
          <ellipse cx="20" cy="35" rx="13" ry="5" fill="#e8c26b" />
          <ellipse cx="20" cy="35" rx="8" ry="2.6" fill="none" stroke="#a8801f" strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  );
}

export function Krampus({ size = 56, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M14 26C6 18 6 8 12 3c0 8 4 13 10 16zM50 26c8-8 8-18 2-23 0 8-4 13-10 16z" fill="#d9c7a3" />
      <path d="M12 30c0-12 9-19 20-19s20 7 20 19c0 13-8 26-20 30C20 56 12 43 12 30z" fill="#3b1d14" />
      <path d="M20 31l9 3-8 3zM44 31l-9 3 8 3z" fill="#f5c542" />
      <path d="M22 46c4 4 16 4 20 0l-3 9h-14z" fill="#8f1d1d" />
      <path d="M30 50l2 10 2-10z" fill="#c2412d" />
      <path d="M25 46l2 4 2-4M35 46l2 4 2-4" fill="#efe7d6" />
    </svg>
  );
}

export function Bell({ size = 28, rung = false, className }: P & { rung?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden style={{ opacity: rung ? 0.3 : 1 }}>
      <path d="M16 4c-6 0-9 5-9 11v5l-3 4h24l-3-4v-5c0-6-3-11-9-11z" fill="#e8c26b" />
      <circle cx="16" cy="27" r="3" fill="#a8801f" />
      <path d="M13 4a3 3 0 016 0" stroke="#a8801f" strokeWidth="2" fill="none" />
      {rung && <path d="M4 4l24 24" stroke="#f3eee4" strokeWidth="2.5" />}
    </svg>
  );
}

export function Fire({ size = 40, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M24 6c2 8 12 12 12 24a12 12 0 01-24 0c0-6 4-9 5-14 2 4 4 5 5 6 1-6-1-11 2-16z" fill="#e2672b" />
      <path d="M24 22c1 5 7 7 7 13a7 7 0 01-14 0c0-4 3-6 4-9 1 2 2 3 3 3 0-3-1-5 0-7z" fill="#f5c542" />
      <rect x="10" y="40" width="28" height="4" rx="2" fill="#5b3a29" />
    </svg>
  );
}

const ELF_HATS = ["#1f6f43", "#b3261e", "#6b4fa0"];
export function Elf({ size = 64, hat = 0, className }: P & { hat?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M16 30C18 14 30 4 46 6c-6 4-8 10-8 18z" fill={ELF_HATS[hat % 3]} />
      <circle cx="47" cy="6" r="4" fill="#f3eee4" />
      <rect x="12" y="27" width="34" height="6" rx="3" fill="#f3eee4" />
      <path d="M10 40l-6-6 8 2zM48 40l6-6-8 2z" fill="#e9b996" />
      <circle cx="29" cy="42" r="15" fill="#f0c6a4" />
      <circle cx="23" cy="41" r="2" fill="#2b1d14" />
      <circle cx="35" cy="41" r="2" fill="#2b1d14" />
      <circle cx="20" cy="47" r="3" fill="#e88b7a" opacity=".55" />
      <circle cx="38" cy="47" r="3" fill="#e88b7a" opacity=".55" />
      <path d="M24 49c3 3 7 3 10 0" stroke="#2b1d14" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Guest({ size = 64, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M14 30c0-12 8-20 18-20s18 8 18 20z" fill="#2b2f45" />
      <rect x="10" y="26" width="44" height="7" rx="3.5" fill="#e8c26b" />
      <circle cx="32" cy="43" r="15" fill="#e2b48c" />
      <circle cx="26" cy="42" r="2" fill="#2b1d14" />
      <circle cx="38" cy="42" r="2" fill="#2b1d14" />
      <path d="M27 50c3 2 7 2 10 0" stroke="#2b1d14" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M14 58c6-6 30-6 36 0" stroke="#b3261e" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function Sack({ size = 120, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden>
      <path d="M38 30c-14 14-24 32-24 52 0 22 20 32 46 32s46-10 46-32c0-20-10-38-24-52z" fill="#7a4b2a" />
      <path d="M38 30c-14 14-24 32-24 52 0 22 20 32 46 32" fill="none" stroke="#5b3a29" strokeWidth="3" />
      <path d="M36 24c8 6 40 6 48 0l-6 10c-10 4-26 4-36 0z" fill="#5b3a29" />
      <path d="M44 22c4-10 28-10 32 0" stroke="#b3261e" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M40 70c10 6 30 6 40 0" stroke="#5b3a29" strokeWidth="2" fill="none" opacity=".6" />
    </svg>
  );
}

export function Crown({ size = 36, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M6 36l-2-22 11 9 9-15 9 15 11-9-2 22z" fill="#e8c26b" />
      <rect x="6" y="36" width="36" height="6" rx="2" fill="#a8801f" />
      <circle cx="24" cy="26" r="3" fill="#b3261e" />
    </svg>
  );
}

export function Lock({ size = 14, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <rect x="3" y="7" width="10" height="8" rx="1.5" fill="currentColor" />
      <path d="M5 7V5a3 3 0 016 0v2" stroke="currentColor" strokeWidth="1.6" fill="none" />
    </svg>
  );
}
