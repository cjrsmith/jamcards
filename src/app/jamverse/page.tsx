import Link from "next/link";

export default function JamversePage() {
  return (
    <main id="main-content" className="shell page-shell">
      <section className="page-intro" aria-labelledby="jamverse-title">
        <p className="eyebrow">Jamverse</p>
        <h1 id="jamverse-title">Explore the Jamverse.</h1>
        <p className="lede">
          Jamverse will bring together upcoming, active, and completed Jams. For now, Jams can be shared directly with their public link.
        </p>
        <Link className="primary-action" href="/concoct">
          Concoct a Jam
        </Link>
      </section>
    </main>
  );
}
