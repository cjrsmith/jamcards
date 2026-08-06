import { notFound, redirect } from "next/navigation";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { GameEditForm } from "@/components/GameEditForm";
import { LoadingLink as Link } from "@/components/LoadingLink";
import { parseGameEditContext } from "@/lib/gamePage";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditGamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/game/${slug}/edit`)}`);

  const { data, error } = await supabase.rpc("get_my_game_edit_context", { p_game_slug: slug });
  if (error) throw new Error("The Game editor could not be loaded.");
  const context = parseGameEditContext(data);
  if (!context) notFound();

  if (!context.canEdit) {
    return (
      <main id="main-content" className="owner-shell attempt-game-page">
        <BoundaryAutoRefresh refreshAt={context.nextBoundaryAt} initialNow={context.evaluatedAt} />
        <section className="attempt-game-form submission-closed-panel">
          <p className="stage-kicker">Editing closed</p>
          <h1>The deadline has passed.</h1>
          <p>{context.jamTitle} was configured to close Game submissions and edits when time expired.</p>
          <Link className="secondary-action" href={`/game/${context.gameSlug}`}>Back to your Game</Link>
        </section>
      </main>
    );
  }

  return (
    <main id="main-content" className="owner-shell attempt-game-page">
      <GameEditForm context={context} />
    </main>
  );
}
