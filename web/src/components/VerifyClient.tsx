"use client";
import dynamic from "next/dynamic";
const Verify = dynamic(() => import("./Verify"), { ssr: false });
export default function VerifyClient({ id }: { id: string }) { return <Verify id={id} />; }
