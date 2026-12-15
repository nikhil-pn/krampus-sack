"use client";

import { useEffect, useState } from "react";
import * as Sfx from "@/lib/sfx";

/** The round sound button in the header. It drives the same saved setting the game's effects read. */
export default function SoundToggle() {
  const [muted, setMuted] = useState(false);
  useEffect(() => setMuted(Sfx.isMuted()), []);
  const toggle = () => { const m = !muted; Sfx.setMuted(m); setMuted(m); if (!m) Sfx.gift(); };
  return (
    <button type="button" className="iconbtn" onClick={toggle} aria-pressed={!muted} aria-label={muted ? "Turn sound effects on" : "Turn sound effects off"} title={muted ? "Sound effects are off" : "Sound effects are on"}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
        {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9.2a4 4 0 010 5.6M18.3 6.5a8 8 0 010 11" />}
      </svg>
    </button>
  );
}
