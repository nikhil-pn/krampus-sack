"use client";
import dynamic from "next/dynamic";
const Duel = dynamic(() => import("./Duel"), { ssr: false });
export default function DuelClient({ id }: { id: string }) { return <Duel id={id} />; }
