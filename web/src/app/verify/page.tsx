import { Footer, Topbar } from "@/components/Chrome";

export default function VerifyIndex() {
  return (
    <main className="wrap inner">
      <Topbar />
      <section className="section page-head">
        <h2>Verify a sack</h2>
        <form action="/verify/go" className="card row wrapflex">
          <label className="muted" htmlFor="id">Game number</label>
          <input id="id" name="id" className="field" inputMode="numeric" placeholder="1" />
          <button className="btn" type="submit">Replay it</button>
        </form>
        <p className="muted small">Game #1 on Sepolia was revealed by the builders as a public example.</p>
      </section>
      <Footer />
    </main>
  );
}
