"use client";
import dynamic from "next/dynamic";

const Game = dynamic(() => import("./Game"), { ssr: false, loading: () => <div className="card"><div className="wait"><div className="spinner" />Lighting the candles…</div></div> });

export default function GameClient() {
  return <Game />;
}
