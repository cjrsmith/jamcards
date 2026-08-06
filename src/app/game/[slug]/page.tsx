import { LoadingLink as Link } from "@/components/LoadingLink";
import { notFound } from "next/navigation";
import { GameThumbnail } from "@/components/GameThumbnail";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { PhysicalJamCard } from "@/components/PhysicalJamCard";
import { getRecipeById } from "@/data/recipes";
import { parseGameEditContext, parsePublicGamePage } from "@/lib/gamePage";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface GamePageProps {
  params: Promise<{ slug: string }>;
}

export default async function GamePage({ params }: GamePageProps) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, { data: { user } }] = await Promise.all([
    supabase.rpc("get_public_game_page", { p_slug: slug }),
    supabase.auth.getUser(),
  ]);

  if (error) {
    throw new Error("The game could not be loaded.");
  }

  const game = parsePublicGamePage(data);

  if (!game) {
    notFound();
  }

  const recipe = getRecipeById(game.modeId);
  let editContext = null;
  if (user) {
    const { data: editData, error: editError } = await supabase.rpc("get_my_game_edit_context", { p_game_slug: slug });
    if (editError) throw new Error("The Game ownership state could not be loaded.");
    editContext = parseGameEditContext(editData);
  }

  if (!recipe) {
    notFound();
  }

  const slots = fromPersistedChallengeCards(game.cards, recipe).map((slot) => ({
    ...slot,
    revealed: true,
    concealed: false,
  }));

  return (
    <main id="main-content" className="game-page">
      {editContext ? <BoundaryAutoRefresh refreshAt={editContext.nextBoundaryAt} initialNow={editContext.evaluatedAt} /> : null}
      <header className="game-header">
        <p className="stage-kicker">{game.gameKind === "participant" ? "Made from an attempt" : "Host Game"} · Completed {formatDate(game.completedOn)}</p>
        <h1>{game.gameTitle}</h1>
        {game.creator ? <p className="game-creator-byline">By <Link href={`/creator/${game.creator.handle}`}>{game.creator.displayName}</Link></p> : null}
        {editContext?.canEdit ? <Link className="secondary-action game-edit-action" href={`/game/${game.gameSlug}/edit`}>Edit Game</Link> : null}
      </header>

      {game.gameKind === "participant" ? <aside className="game-provenance"><strong>Made from an attempt</strong><span>An independent Game made from the source Jam hand.</span></aside> : null}

      <section className="game-information" aria-labelledby="game-information-title">
        <h2 className="sr-only" id="game-information-title">Game information</h2>
        <div className="game-hero-image">
<GameThumbnail src={game.thumbnailUrl} title={game.gameTitle} />
        </div>
        <div className="game-copy">
          <p>{game.description}</p>
          <div className="game-links">
            <a
              className="primary-action"
              href={game.gameUrl}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
            >
              Open game
            </a>
            {game.sourceUrl ? (
              <a
                className="secondary-action"
                href={game.sourceUrl}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
              >
                View source
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <section className="associated-jam" aria-labelledby="associated-jam-title">
        <p className="stage-kicker">Made from</p>
        <h2 id="associated-jam-title">
          <Link href={`/jam/${game.jamSlug}`}>{game.jamTitle}</Link>
        </h2>
        <p>Recipe · {recipe.name}</p>
        <ol className="jam-hand game-jam-hand" aria-label="Jam cards">
          {slots.map((slot) => (
            <PhysicalJamCard
              key={slot.position}
              slot={slot}
              selected={false}
              selectable={false}
              forceReveal
              onSelect={() => undefined}
            />
          ))}
        </ol>
      </section>
    </main>
  );
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
