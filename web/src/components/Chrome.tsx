import Link from "next/link";
import { SACK_ADDRESS, addrUrl } from "@/lib/chain";
import SoundToggle from "./SoundToggle";

export function Topbar() {
  return (
    <header className="topbar-shell">
      <div className="topbar">
        <nav className="nav left" aria-label="About the game">
          <Link href="/#demo">Demo</Link>
          <Link href="/#how">How to play</Link>
          <Link href="/#why">Why encrypted</Link>
        </nav>
        <Link href="/" className="brand" aria-label="Krampus Sack, home">Krampus Sack</Link>
        <nav className="nav right" aria-label="Verify and code">
          <Link href="/verify">Verify a sack</Link>
          <a className="code" href="https://github.com/nikhil-pn/krampus-sack" target="_blank" rel="noreferrer">Code</a>
          <SoundToggle />
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="notice">
      <nav className="footnav" aria-label="Site">
        <Link href="/#how">How to play</Link>
        <Link href="/#why">Why encrypted</Link>
        <Link href="/verify">Verify a sack</Link>
        <a href="https://github.com/nikhil-pn/krampus-sack" target="_blank" rel="noreferrer">Code</a>
      </nav>
      <p><b>This project is not audited, endorsed or operated by Zama. Use at your own risk.</b></p>
      <p>
        Hackathon entry, Sepolia testnet only. Prizes are test cUSDT (cUSDTMock, ERC-7984) with no value. Built on the
        FHEVM. Contract <a href={addrUrl(SACK_ADDRESS)} target="_blank" rel="noreferrer" className="mono">{SACK_ADDRESS}</a>.
        Krampus is a public-domain Alpine folk figure.
      </p>
    </footer>
  );
}
