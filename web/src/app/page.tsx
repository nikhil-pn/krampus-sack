import GameClient from "@/components/GameClient";
import { Footer, Topbar } from "@/components/Chrome";
import Hall from "@/components/Hall";
import { HeroScene } from "@/components/Scene";
import { Bell, Coal, Coins, Crown, Fire, Gift, Krampus } from "@/components/Art";

export default function Home() {
  return (
    <main>
      <Topbar />
      <section className="hero">
        <HeroScene />
        <div className="hero-copy">
          <h1>Every on-chain mystery box is <em>already open</em>. This sack isn't.</h1>
          <p>
            Reach into a sack of sixteen wrapped gifts with three elves. Krampus is in there somewhere, and every round
            there is more of him. Stay by the fire to bank your haul. Hold your bell, and if he grabs you, slip him
            into an elf's path. Nobody at the table can see where.
          </p>
          <div className="hero-actions">
            <a className="btn glass big" href="#table">Take a seat at the table</a>
            <a className="hero-link" href="#how">How to play</a>
          </div>
        </div>
      </section>

      <div className="wrap">
      <section className="table-section" id="table">
        <GameClient />
      </section>

      <section className="section" id="demo">
        <h2>Demo</h2>
        <div className="card" style={{ padding: 12 }}>
          <video src="/krampus-demo.mp4" controls preload="metadata" playsInline style={{ width: "100%", borderRadius: 12, display: "block" }} />
        </div>
      </section>

      <section className="section" id="how">
        <h2>How to play</h2>
        <div className="cols">
          <div className="card"><Gift size={36} /><h3>Reach or stay</h3><p className="muted small">Four rounds. Each round you and the three elves (Holly, Tinsel, Grub) each take one gift, in seat order. <b>One of your four gifts is a sure Krampus and another is the jackpot</b>; nobody can see which. Staying is permanent: you keep your haul and get +1 a round by the fire. Your choice is encrypted, so every seat looks like it reached.</p></div>
          <div className="card"><Bell size={36} /><h3>Ring the bell</h3><p className="muted small">Everyone starts with one bell. Pull Krampus while holding it and he goes back into the sack, into the path of the elf you named. Pull him without a bell and he takes your whole haul. The elves ring theirs too, and they aim Krampus at whoever is leading, which can be you. They read the encrypted hauls; you can't.</p></div>
          <div className="card"><Fire size={36} /><h3>Biggest haul wins</h3><p className="muted small">When the sack is empty, the contract finds the biggest haul without decrypting anything and reveals only the winning seat. Your haul is paid to you as confidential cUSDT, <b>tripled if you win</b> (the multiplier is picked under encryption). Gifts: coal 0 · small 2 · big 5 · jackpot 15.</p></div>
        </div>
        <div className="card duel-invite" style={{ marginTop: 16 }}>
          <div className="row"><Crown size={32} /><h3 style={{ margin: 0 }}>Dare a friend: each of you hides Krampus for the other</h3></div>
          <p className="muted small" style={{ marginTop: 8 }}>
            After you fill a sack, pick which of your friend's four gifts hides Krampus and which hides the jackpot, and press
            "Seal the dare and copy link". Your sack then waits for them. When your friend accepts, they pick where Krampus and the
            jackpot hide in yours, and you both play at the same time: same three elves, same elf gifts, same other draws, each of you
            against the hiding places the other chose. Every choice is encrypted in the browser: neither of you sees the other's
            hiding places (until your own sack is open) or the other's haul (ever). When both sacks are open, the contract compares the
            two hauls under FHE and reveals only who won; the winner gets +30 cUSDT (at most 5 dare prizes a day), and equal hauls go
            to Krampus's coin, an encrypted random bit. Nobody accepted yet? Cancel the dare and play your sack alone. Both sacks stay
            sealed until the dare is settled, or voided 6 hours after an abandoned accept. No friend at hand? Accept one of the open
            dares in the lobby.
          </p>
        </div>
        <div className="legend" aria-label="What a gift can be">
          <span><Coal size={34} /> coal <b>0</b></span>
          <span><Coins size={34} n={2} /> small gift <b>+2</b></span>
          <span><Coins size={34} n={4} /> big gift <b>+5</b></span>
          <span><Coins size={34} n={5} /> jackpot <b>+15</b></span>
          <span><Krampus size={36} /> Krampus</span>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Published odds (per gift, drawn on-chain with FHE.randEuint8(16))</h3>
          <div className="tablewrap"><table className="t">
            <thead><tr><th>draw r (0–15)</th><th>round 1</th><th>round 2</th><th>round 3</th><th>round 4</th></tr></thead>
            <tbody>
              <tr><td>Krampus (r &lt; 2 + round)</td><td>2/16</td><td>3/16</td><td>4/16</td><td>5/16</td></tr>
              <tr><td>coal (up to r = 5)</td><td>4/16</td><td>3/16</td><td>2/16</td><td>1/16</td></tr>
              <tr><td>small gift +2 (6–10)</td><td colSpan={4}>5/16</td></tr>
              <tr><td>big gift +5 (11–14)</td><td colSpan={4}>4/16</td></tr>
              <tr><td>jackpot +15 (15)</td><td colSpan={4}>1/16</td></tr>
            </tbody>
          </table></div>
          <p className="tiny muted">These odds hold for every elf gift and for two of your four gifts; your other two are the hidden sure Krampus and the jackpot (an elf's bell can still drop Krampus on it; house places: one 8-bit FHE draw mod 12, each of the 12 placements 21 or 22 in 256; in a dare, your rival's choice). A re-planted Krampus overwrites the target gift. The bound 16 is a power of two, so the draw has no modulo bias.</p>
        </div>
      </section>

      <Hall />

      <section className="section" id="why">
        <h2>Why it has to be encrypted</h2>
        <div className="cols two">
          <div className="card"><h3>A public sack is no game</h3><p className="muted small">The adversary is you, the player, and anyone watching the chain. If the hiding places sat in storage in the clear, you would sit out the Krampus gift and reach for the jackpot. Here the sack is 16 FHE ciphertexts, and the hiding places are written by an oblivious FHE select over all four of your gifts, so even the write pattern says nothing.</p></div>
          <div className="card"><h3>Hidden hauls make you a target</h3><p className="muted small">The elves gang up on the leader: they read the encrypted hauls and aim Krampus at the leader's next draw. You never see their hauls or their stop thresholds, so you can't tell when you are the target or when to stay. Public scores would make the stop decision trivial.</p></div>
          <div className="card"><h3>A visible dare is a solved duel</h3><p className="muted small">In a dare you play against a real person's secret: where they hid your Krampus. If you could read it, you would just stay by the fire that round. If you could read their haul, you would know exactly when you are safe to stop. All of it stays ciphertext, and the contract compares the hauls with FHE.gt / FHE.lt, publishing one number: who won.</p></div>
          <div className="card"><h3>A public bell is no ambush</h3><p className="muted small">The re-plant is an oblivious write: every candidate slot is rewritten, only the chosen one becomes Krampus. Nobody can tell whether a bell rang or where he went, and your payout amount is never in the clear.</p></div>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Fair, and you can check it</h3>
          <p className="muted small">
            Gifts and elf temperaments come from on-chain FHE randomness against the odds above. The winner is revealed
            with a KMS decryption proof that the contract verifies with FHE.checkSignatures. After a game you can choose
            to publish the full history (every draw, every move and bell plan, the elves' hidden thresholds and the final hauls) and replay it in your browser, re-deriving every elf decision, on the{" "}
            <a href="/verify">verify page</a>.
          </p>
        </div>
      </section>

      <Footer />
      </div>
    </main>
  );
}
