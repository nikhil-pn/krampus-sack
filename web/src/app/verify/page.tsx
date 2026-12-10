import { Footer, Topbar } from "@/components/Chrome";

export default function VerifyIndex() {
  return (
    <main className="wrap">
      <Topbar />
      <section className="section">
        <h2>Verify a sack</h2>
        <form action="/verify/go" className="card row wrapflex">
          <label className="muted" htmlFor="id">Game number</label>
          <input id="id" name="id" inputMode="numeric" placeholder="1" style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "transparent", color: "var(--paper)" }} />
          <button className="btn" type="submit">Replay it</button>
        </form>
        <p className="muted small">Game #1 on Sepolia was revealed by the builders as a public example.</p>
      </section>
      <Footer />
    </main>
  );
}
