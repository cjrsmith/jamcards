import { CompactJamFan } from "@/components/CompactJamFan";
import { GameThumbnail } from "@/components/GameThumbnail";
import { LoadingLink as Link } from "@/components/LoadingLink";
import type { MyGameRow } from "@/lib/myGames";
import type { ChallengeCardSlot } from "@/types";

export interface GameShelfEntry extends MyGameRow { slots: ChallengeCardSlot[]; }

export function ShelfContent({ games, page, hasNextPage }: { games: GameShelfEntry[]; page: number; hasNextPage: boolean }) {
  if (games.length === 0 && page === 1) return <section className="shelf-empty"><h2>No Games yet.</h2><p>Finish a Jam, then add the Game you made.</p><Link className="primary-action" href="/jamverse?state=mine">View My Jams</Link></section>;
  return (
    <section className="shelf-section" aria-labelledby="games-title">
      <h2 id="games-title" className="visually-hidden">Games</h2>
      {games.length > 0 ? <div className="shelf-grid">{games.map((game) => {
        return <article className="shelf-card" key={game.slug}><CompactJamFan slots={game.slots} jamTitle={game.jamTitle} /><div className="shelf-thumbnail"><GameThumbnail src={game.thumbnailUrl} title={game.title} decorative /></div><h3><Link className="shelf-game-title" href={`/game/${game.slug}`} title={game.title}>{game.title}</Link></h3><time dateTime={game.completedOn}>{formatDate(game.completedOn)}</time><small title={game.jamTitle}>{game.jamTitle}</small></article>;
      })}</div> : <p className="creator-page-empty">No Games are on this page.</p>}
      {page > 1 || hasNextPage ? <nav className="jamverse-pagination" aria-label="My Games pages">{page > 1 ? <Link className="secondary-action" href={page === 2 ? "/shelf" : `/shelf?page=${page - 1}`}>Previous</Link> : <span />}<span>Page {page}</span>{hasNextPage ? <Link className="secondary-action" href={`/shelf?page=${page + 1}`}>Next</Link> : <span />}</nav> : null}
    </section>
  );
}

function formatDate(value: string) { return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }
