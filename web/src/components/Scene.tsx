// The night the whole site lives in: a twilight sky, soft snow hills lit pink and peach, and a village of
// warm windows in the valleys. Inline SVG and CSS only (no images, no canvas).
import { Sleigh } from "./Art";

/** Small deterministic generator, so the server and the browser draw the same village and the same snow. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

type Light = { x: number; y: number; w: number; h: number; glow: number; twinkle: boolean; delay: number };
/** Window lights scattered in clusters. Each cluster is [centre x %, centre y %, spread x %, spread y %, count]. */
function village(seed: number, clusters: [number, number, number, number, number][]): Light[] {
  const rnd = seeded(seed);
  const out: Light[] = [];
  for (const [cx, cy, sx, sy, n] of clusters) {
    for (let i = 0; i < n; i++) {
      // Two draws averaged: lights gather toward the middle of a cluster and thin out at its edge.
      const x = cx + ((rnd() + rnd()) / 2 - 0.5) * 2 * sx;
      const y = cy + ((rnd() + rnd()) / 2 - 0.5) * 2 * sy;
      const near = Math.min(1, Math.max(0, (y - 64) / 30)); // lower on the hill is nearer, so a little bigger
      const w = 4.5 + near * 5 + rnd() * 3;
      out.push({ x, y, w, h: w * 0.68, glow: 11 + near * 13 + rnd() * 7, twinkle: rnd() < 0.3, delay: rnd() * 6 });
    }
  }
  return out;
}

function Lights({ lights, className }: { lights: Light[]; className: string }) {
  return (
    <svg className={className} width="100%" height="100%" aria-hidden focusable="false">
      {lights.map((l, i) => (
        <g key={i} className={l.twinkle ? "twinkle" : undefined} style={l.twinkle ? { animationDelay: `-${l.delay.toFixed(2)}s` } : undefined}>
          <circle cx={`${l.x.toFixed(2)}%`} cy={`${l.y.toFixed(2)}%`} r={l.glow.toFixed(1)} fill="url(#ks-glow)" />
          <rect x={`${l.x.toFixed(2)}%`} y={`${l.y.toFixed(2)}%`} width={l.w.toFixed(1)} height={l.h.toFixed(1)} rx={(l.h / 2.6).toFixed(1)}
            transform={`translate(${(-l.w / 2).toFixed(1)} ${(-l.h / 2).toFixed(1)})`} fill="#ffe2a0" />
        </g>
      ))}
    </svg>
  );
}

const HERO_LIGHTS = village(7, [
  [46, 79, 9, 7, 30],
  [55, 88, 7, 5, 14],
  [35, 87, 5, 4, 9],
  [89, 86, 4, 5, 13],
  [9, 88, 4, 4, 8],
]);
const CALM_LIGHTS = village(21, [
  [22, 80, 6, 10, 9],
  [71, 84, 7, 9, 11],
  [94, 76, 3, 8, 4],
]);

/** The landing hero: big hills, the village and the red sleigh. Scrolls with the page. */
export function HeroScene() {
  return (
    <div className="hero-scene" aria-hidden>
      <div className="hero-stage">
        <svg className="hills" viewBox="0 0 1440 600" preserveAspectRatio="none" focusable="false">
          <defs>
            <linearGradient id="hs-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7387ca" /><stop offset="1" stopColor="#5d78bd" /></linearGradient>
            <linearGradient id="hs-left" x1=".1" y1="0" x2=".75" y2="1">
              <stop offset="0" stopColor="#ecc9d8" /><stop offset=".3" stopColor="#d2a9c6" /><stop offset=".68" stopColor="#9d85b6" /><stop offset="1" stopColor="#746fae" />
            </linearGradient>
            <linearGradient id="hs-right" x1="0" y1=".15" x2="1" y2=".9">
              <stop offset="0" stopColor="#e2bdd0" /><stop offset=".42" stopColor="#bb9bc4" /><stop offset="1" stopColor="#7a78b6" />
            </linearGradient>
            <linearGradient id="hs-dome" x1="0" y1=".2" x2="1" y2=".8">
              <stop offset="0" stopColor="#fbd9cc" /><stop offset=".45" stopColor="#edb4b9" /><stop offset="1" stopColor="#a98bc0" />
            </linearGradient>
            <linearGradient id="hs-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b79bc6" /><stop offset=".55" stopColor="#8a79b2" /><stop offset="1" stopColor="#5f62a4" /></linearGradient>
            <linearGradient id="hs-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9483ba" /><stop offset=".5" stopColor="#6a67a8" /><stop offset="1" stopColor="#404b8c" /></linearGradient>
            <linearGradient id="hs-lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
            <linearGradient id="hs-shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3d4a94" stopOpacity="0" /><stop offset="1" stopColor="#3d4a94" stopOpacity=".5" /></linearGradient>
          </defs>
          {/* far ridge, almost sky */}
          <path d="M0 318C150 276 270 262 390 292c140 36 220 96 380 88 140-8 215-82 350-116 120-30 236-6 320 26V600H0z" fill="url(#hs-far)" opacity=".8" />
          {/* the big dome on the left */}
          <path d="M0 168C52 112 118 84 186 92c118 14 226 148 362 262 82 68 168 98 262 100V600H0z" fill="url(#hs-left)" />
          <path d="M0 168C52 112 118 84 186 92c60 8 116 46 170 98-70-36-150-40-226-12C80 196 34 226 0 252z" fill="url(#hs-lit)" />
          <path d="M186 92c118 14 226 148 362 262 82 68 168 98 262 100V600H420C470 470 380 250 186 92z" fill="url(#hs-shade)" />
          {/* the hill on the right */}
          <path d="M690 478c118-36 206-142 318-246 72-66 146-94 226-72 88 24 158 84 206 128V600H690z" fill="url(#hs-right)" />
          <path d="M690 478c118-36 206-142 318-246 72-66 146-94 226-72-70 4-130 40-190 104-96 104-196 186-364 214z" fill="url(#hs-lit)" opacity=".7" />
          {/* the valley between them */}
          <path d="M0 372c150-40 318-22 462 26 132 44 236 52 358 30 140-26 262-66 384-44 102 18 180 40 236 30V600H0z" fill="url(#hs-mid)" />
          {/* a small lit dome, far right */}
          <path d="M1108 600c18-134 100-246 206-258 52-6 96 12 126 34v224z" fill="url(#hs-dome)" />
          <path d="M1314 342c52-6 96 12 126 34v224h-60c30-90 20-190-66-258z" fill="url(#hs-shade)" opacity=".8" />
          {/* nearest snow, where the village sits */}
          <path d="M0 492c196-50 416-22 640 10 226 32 470-32 800 6V600H0z" fill="url(#hs-front)" />
        </svg>
        <Lights lights={HERO_LIGHTS} className="lights" />
        <div className="sleigh"><Sleigh size={112} /></div>
      </div>
    </div>
  );
}

/** Behind every page: the same sky, low dusk hills fixed at the bottom of the window, and slow snow. */
export function Night() {
  const rnd = seeded(3);
  const flakes = Array.from({ length: 22 }, () => ({
    left: rnd() * 100, size: 2 + rnd() * 3, dur: 16 + rnd() * 20, delay: rnd() * 30, drift: (rnd() - 0.5) * 120, o: 0.35 + rnd() * 0.5, y: rnd() * 70,
  }));
  return (
    <div className="night" aria-hidden>
      <svg className="night-hills" viewBox="0 0 1440 300" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id="nh-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f5ea8" /><stop offset="1" stopColor="#34508f" /></linearGradient>
          <linearGradient id="nh-mid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5a5a9c" /><stop offset="1" stopColor="#3d4687" /></linearGradient>
          <linearGradient id="nh-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#524f8c" /><stop offset="1" stopColor="#2f3a78" /></linearGradient>
          <linearGradient id="nh-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9b3c9" stopOpacity=".3" /><stop offset=".5" stopColor="#d9b3c9" stopOpacity="0" /></linearGradient>
        </defs>
        <path d="M0 128c170-52 330-58 490-14 150 42 262 58 410 28 180-36 340-88 540-40V300H0z" fill="url(#nh-far)" />
        <path d="M0 96C90 60 180 52 262 76c132 38 226 122 380 136 130 12 240-30 360-52 150-28 300-8 438 44V300H0z" fill="url(#nh-mid)" />
        <path d="M0 96C90 60 180 52 262 76c132 38 226 122 380 136 130 12 240-30 360-52 150-28 300-8 438 44V300H0z" fill="url(#nh-rim)" />
        <path d="M0 232c210-48 452-30 700 6 260 38 480-30 740-2V300H0z" fill="url(#nh-front)" />
      </svg>
      <Lights lights={CALM_LIGHTS} className="night-lights" />
      <div className="snow">
        {flakes.map((f, i) => (
          <span key={i} style={{
            left: `${f.left.toFixed(2)}%`, width: `${f.size.toFixed(1)}px`, height: `${f.size.toFixed(1)}px`, opacity: Number(f.o.toFixed(2)),
            animationDuration: `${f.dur.toFixed(1)}s`, animationDelay: `-${f.delay.toFixed(1)}s`,
            ["--drift" as string]: `${f.drift.toFixed(0)}px`, ["--rest" as string]: `${f.y.toFixed(0)}vh`,
          }} />
        ))}
      </div>
    </div>
  );
}
