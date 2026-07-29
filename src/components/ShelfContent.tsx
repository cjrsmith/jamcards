import Link from "next/link";
import { CompactJamFan } from "@/components/CompactJamFan";
import { GameSubmissionGate } from "@/components/GameSubmissionGate";
import { GameThumbnail } from "@/components/GameThumbnail";
import type { ChallengeCardSlot } from "@/types";

export interface AwaitingShelfEntry {
  challengeId: string;
  jamSlug: string;
  jamTitle: string;
  slots: ChallengeCardSlot[];
  expiryLabel: string;
  minimumCompletedOn: string;
}

export interface CompletedShelfEntry {
  gameSlug: string;
  gameTitle: string;
  completedOn: string;
  thumbnailUrl: string | null;
  jamTitle: string;
  slots: ChallengeCardSlot[];
}

export function ShelfContent({
  awaiting,
  completed,
  dismissalScope,
}: {
  awaiting: AwaitingShelfEntry[];
  completed: CompletedShelfEntry[];
  dismissalScope: string;
}) {
  if (awaiting.length === 0 && completed.length === 0) {
    return (
      <section className="shelf-empty">
        <h2>Your Shelf is empty.</h2>
        <p>Finished Jams and their games will collect here.</p>
        <Link className="primary-action" href="/concoct">Concoct a Jam</Link>
      </section>
    );
  }

  return (
    <>
      {awaiting.length > 0 ? (
        <section className="shelf-section" aria-labelledby="awaiting-title">
          <h2 id="awaiting-title">Waiting for a game</h2>
          <div className="shelf-grid">
            {awaiting.map((entry) => (
              <article className="shelf-card shelf-card-awaiting" key={entry.challengeId}>
                <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
                <div className="shelf-thumbnail shelf-thumbnail-empty">
                  <span>Add your finished game</span>
                </div>
                <h3><Link href={`/jam/${entry.jamSlug}`}>{entry.jamTitle}</Link></h3>
                <p>{entry.expiryLabel}</p>
                <GameSubmissionGate
                  challengeId={entry.challengeId}
                  jamSlug={entry.jamSlug}
                  jamTitle={entry.jamTitle}
                  eligible
                  automatic={false}
                  dismissalScope={dismissalScope}
                  minimumCompletedOn={entry.minimumCompletedOn}
                />
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {completed.length > 0 ? (
        <section className="shelf-section" aria-labelledby="completed-title">
          <h2 id="completed-title">Completed games</h2>
          <div className="shelf-grid">
            {completed.map((entry) => (
              <Link className="shelf-card shelf-card-link" href={`/game/${entry.gameSlug}`} key={entry.gameSlug}>
                <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
                <div className="shelf-thumbnail">
<GameThumbnail src={entry.thumbnailUrl} title={entry.gameTitle} decorative />
                </div>
                <h3>{entry.gameTitle}</h3>
                <time dateTime={entry.completedOn}>{formatDate(entry.completedOn)}</time>
                <small>{entry.jamTitle}</small>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
