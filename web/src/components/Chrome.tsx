import Link from "next/link";
import { SACK_ADDRESS, addrUrl } from "@/lib/chain";
import { Sack } from "./Art";

export function Topbar() {
  return (
    <div className="topbar">
      <Link href="/" className="brand"><Sack size={34} /> Krampus Sack</Link>
      <nav className="nav">
        <Link href="/#how">How to play</Link>
        <Link href="/#why">Why encrypted</Link>
        <Link href="/verify">Verify a sack</Link>
        <a href="https://github.com/nikhil-pn/krampus-sack" target="_blank" rel="noreferrer">Code</a>
      </nav>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="notice">
      <p><b>This project is not audited, endorsed or operated by Zama. Use at your own risk.</b></p>
      <p>
        Hackathon entry, Sepolia testnet only. Prizes are test cUSDT (cUSDTMock, ERC-7984) with no value. Built on the
        FHEVM. Contract <a href={addrUrl(SACK_ADDRESS)} target="_blank" rel="noreferrer" className="mono">{SACK_ADDRESS}</a>.
        Krampus is a public-domain Alpine folk figure.
      </p>
    </footer>
  );
}
