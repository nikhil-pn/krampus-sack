import DuelClient from "@/components/DuelClient";
import { Footer, Topbar } from "@/components/Chrome";

export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="wrap inner">
      <Topbar />
      <section className="section page-head">
        <h2>Duel</h2>
        <p className="muted">Two players, the same elves and elf gifts, each hiding Krampus in the other's sack, two hidden hauls. The chain compares them under FHE and reveals only who won.</p>
        <DuelClient id={/^\d+$/.test(id) ? id : "0"} />
      </section>
      <Footer />
    </main>
  );
}
