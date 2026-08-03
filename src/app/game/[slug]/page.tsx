import { LoadingLink as Link } from "@/components/LoadingLink";
import { notFound } from "next/navigation";
import { GameThumbnail } from "@/components/GameThumbnail";
import { PhysicalJamCard } from "@/components/PhysicalJamCard";
import { getRecipeById } from "@/data/recipes";
import { parsePublicGamePage } from "@/lib/gamePage";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface GamePageProps {
  params: Promise<{ slug: string }>;
}

export default async function GamePage({ params }: GamePageProps) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_game_page", { p_slug: slug });

  if (error) {
    throw new Error("The game could not be loaded.");
  }

  const game = parsePublicGamePage(data);

  if (!game) {
    notFound();
  }

  const recipe = getRecipeById(game.modeId);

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
      <header className="game-header">
        <p className="stage-kicker">{game.gameKind === "participant" ? "Made from an attempt" : "Host Game"} · Completed {formatDate(game.completedOn)}</p>
        <h1>{game.gameTitle}</h1>
        {game.creator ? <p className="game-creator-byline">By <Link href={`/creator/${game.creator.handle}`}>{game.creator.displayName}</Link></p> : null}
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
