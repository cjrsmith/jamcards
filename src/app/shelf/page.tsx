import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ShelfPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main id="main-content" className="shell page-shell">
      <section className="page-intro" aria-labelledby="shelf-title">
        <p className="eyebrow">My Shelf</p>
        <h1 id="shelf-title">Your Jams will live here.</h1>
        <p className="lede">
          {user
            ? "Your Shelf will collect completed Jams, submitted games, and Jams still waiting for a game. Game submissions are the next part of the Shelf foundation."
            : "Sign in to build a Shelf of your completed Jams and the games you make from them."}
        </p>
        <Link className="primary-action" href={user ? "/concoct" : "/sign-in"}>
          {user ? "Concoct a Jam" : "Sign in / Sign up"}
        </Link>
      </section>
    </main>
  );
}
