import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { ArtDefs } from "@/components/Art";
import { Night } from "@/components/Scene";
import "./globals.css";

const display = Instrument_Serif({ subsets: ["latin"], variable: "--font-display", weight: "400", style: ["normal", "italic"] });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Krampus Sack: a confidential gift game",
  description: "Reach into an encrypted sack of gifts with three elves. Krampus is hiding somewhere. Built on FHEVM, played on Sepolia.",
};

export const viewport: Viewport = { themeColor: "#16305f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <ArtDefs />
        <Night />
        {children}
      </body>
    </html>
  );
}
