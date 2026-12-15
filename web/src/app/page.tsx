import GameClient from "@/components/GameClient";
import { Footer, Topbar } from "@/components/Chrome";
import Hall from "@/components/Hall";
import { Bell, Crown, Fire, Gift, Krampus, Sack } from "@/components/Art";

export default function Home() {
  return (
    <main className="wrap">
      <Topbar />
      <section className="hero">
        <div>
          <h1>Every on-chain mystery box is <em>already open</em>. This sack isn't.</h1>
          <p>
            Reach into a sack of sixteen wrapped gifts with three elves. Krampus is in there somewhere, and every round
            there is more of him. Stay by the fire to bank your haul. Hold your bell, and if he grabs you, slip him
            into an elf's path. Nobody at the table can see where.
          </p>
        </div>
        <div className="hero-art"><Sack size={130} /><div style={{ position: "absolute", top: 0, right: 40 }}><Krampus size={56} /></div></div>
      </section>

      <GameClient />

      <section className="section" id="how">
        <h2>How to play</h2>
        <div className="cols">
          <div className="card"><Gift size={36} /><h3>Reach or stay</h3><p className="muted small">Four rounds. Each round you and the three elves (Holly, Tinsel, Grub) each take one gift, in seat order. Staying is permanent: you keep your haul and get +1 a round by the fire. Your choice is encrypted, so every seat looks like it reached.</p></div>
          <div className="card"><Bell size={36} /><h3>Ring the bell</h3><p className="muted small">Everyone starts with one bell. Pull Krampus while holding it and he goes back into the sack, into the path of the elf you named. Pull him without a bell and he takes your whole haul. The elves ring theirs too, and they aim Krampus at whoever is leading, which can be you. They read the encrypted hauls; you can't.</p></div>
          <div className="card"><Fire size={36} /><h3>Biggest haul wins</h3><p className="muted small">When the sack is empty, the contract finds the biggest haul without decrypting anything and reveals only the winning seat. Your haul is paid to you as confidential cUSDT, <b>tripled if you win</b> (the multiplier is picked under encryption). Gifts: coal 0 · small 2 · big 5 · jackpot 15.</p></div>
        </div>
        <div className="card duel-invite" style={{ marginTop: 16 }}>
          <div className="row"><Crown size={32} /><h3 style={{ margin: 0 }}>Duel a friend on the same sealed sack</h3></div>
          <p className="muted small" style={{ marginTop: 8 }}>
            After you fill a sack, press "Offer and copy link". Your friend plays the exact same 16 encrypted gifts against the same
            three elves (duplicate format: the luck is identical, only your choices differ). Neither of you can decrypt the
            other's haul. When both sacks are open, the contract compares the two hauls under FHE and reveals only who won;
            the winner gets +15 cUSDT, and equal hauls go to Krampus's coin, an encrypted random bit. Both sacks stay sealed until
            the duel is settled. Duels are opt-in: only a sack its player offered can be accepted. The rival's sack is paid only
            through the duel, because the challenger has already seen four of its draws.
          </p>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Published odds (per gift, drawn on-chain with FHE.randEuint8(16))</h3>
          <table className="t">
            <thead><tr><th>draw r (0–15)</th><th>round 1</th><th>round 2</th><th>round 3</th><th>round 4</th></tr></thead>
            <tbody>
              <tr><td>Krampus (r &lt; 2 + round)</td><td>2/16</td><td>3/16</td><td>4/16</td><td>5/16</td></tr>
              <tr><td>coal (up to r = 5)</td><td>4/16</td><td>3/16</td><td>2/16</td><td>1/16</td></tr>
              <tr><td>small gift +2 (6–10)</td><td colSpan={4}>5/16</td></tr>
              <tr><td>big gift +5 (11–14)</td><td colSpan={4}>4/16</td></tr>
              <tr><td>jackpot +15 (15)</td><td colSpan={4}>1/16</td></tr>
            </tbody>
          </table>
          <p className="tiny muted">A re-planted Krampus overwrites the target gift. The bound 16 is a power of two, so the draw has no modulo bias.</p>
        </div>
      </section>

      <Hall />

      <section className="section" id="why">
        <h2>Why it has to be encrypted</h2>
        <div className="cols two">
          <div className="card"><h3>A public sack is no game</h3><p className="muted small">The adversary is you, the player, and anyone watching the chain. If gifts sat in storage in the clear, you would read where Krampus is and only reach when it is safe. Here the sack is 16 FHE ciphertexts the contract computes on without ever seeing.</p></div>
          <div className="card"><h3>Hidden hauls make you a target</h3><p className="muted small">The elves gang up on the leader: they read the encrypted hauls and aim Krampus at the leader's next draw. You never see their hauls or their stop thresholds, so you can't tell when you are the target or when to stay. Public scores would make the stop decision trivial.</p></div>
          <div className="card"><h3>A visible rival is a solved duel</h3><p className="muted small">In a duel you race a real person on the same sack. If you could read their haul, you would know exactly when you are safe to stop; if you could read the sack, you would know every gift. Both stay ciphertexts, and the contract compares the hauls with FHE.gt / FHE.eq, publishing one number: who won.</p></div>
          <div className="card"><h3>A public bell is no ambush</h3><p className="muted small">The re-plant is an oblivious write: every candidate slot is rewritten, only the chosen one becomes Krampus. Nobody can tell whether a bell rang or where he went, and your payout amount (×1 or ×3) is never in the clear.</p></div>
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
    </main>
  );
}
