import VerifyClient from "@/components/VerifyClient";
import { Footer, Topbar } from "@/components/Chrome";

export default async function VerifyGame({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="wrap inner">
      <Topbar />
      <section className="section page-head">
        <h2>Verify a sack</h2>
        <p className="muted">Decrypts a revealed game's full history through the public relayer and replays it with the published rules.</p>
        <VerifyClient id={/^\d+$/.test(id) ? id : "0"} />
      </section>
      <Footer />
    </main>
  );
}
