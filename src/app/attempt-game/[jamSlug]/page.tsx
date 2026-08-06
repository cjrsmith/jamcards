import { notFound, redirect } from "next/navigation";
import { AttemptGameForm } from "@/components/AttemptGameForm";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { LoadingLink as Link } from "@/components/LoadingLink";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AttemptGamePage({ params }: { params: Promise<{ jamSlug: string }> }) {
  const { jamSlug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/attempt-game/${jamSlug}`)}`);
  const { data, error } = await supabase.rpc("get_my_attempt_game_context", { p_jam_slug: jamSlug });
  if (error) throw new Error("This attempt could not be loaded.");
  if (!data || typeof data !== "object" || Array.isArray(data)) notFound();
  const context = data as Record<string, unknown>;
  if (context.has_outcome === true) redirect("/shelf#attempts");
  if (typeof context.jam_title !== "string" || typeof context.minimum_completed_on !== "string") notFound();
  if (context.can_submit !== true) {
    return (
      <main id="main-content" className="owner-shell attempt-game-page">
        {typeof context.evaluated_at === "string" ? <BoundaryAutoRefresh refreshAt={typeof context.next_boundary_at === "string" ? context.next_boundary_at : null} initialNow={context.evaluated_at} /> : null}
        <section className="attempt-game-form submission-closed-panel">
          <p className="stage-kicker">Submission unavailable</p>
          <h1>{context.submission_state === "closed" ? "The deadline has passed." : "Submissions have not opened yet."}</h1>
          <p>{context.jam_title} cannot accept your Game right now.</p>
          <Link className="secondary-action" href={`/jam/${jamSlug}`}>Back to the Jam</Link>
        </section>
      </main>
    );
  }
  return (
    <main id="main-content" className="owner-shell attempt-game-page">
      <AttemptGameForm jamSlug={jamSlug} jamTitle={context.jam_title} minimumCompletedOn={context.minimum_completed_on} />
    </main>
  );
}
