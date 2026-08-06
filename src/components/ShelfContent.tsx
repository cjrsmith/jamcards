import { LoadingLink as Link } from "@/components/LoadingLink";
import { AttemptGameControl } from "@/components/AttemptGameControl";
import { CompactJamFan } from "@/components/CompactJamFan";
import { GameSubmissionGate } from "@/components/GameSubmissionGate";
import { GameThumbnail } from "@/components/GameThumbnail";
import { LocalDateTime } from "@/components/LocalDateTime";
import type { AttemptGameSummary } from "@/lib/jamAttempts";
import type { GameSubmissionState } from "@/lib/gameSubmission";
import type { ChallengeCardSlot } from "@/types";

export interface AttemptShelfEntry {
  jamSlug: string;
  jamTitle: string;
  slots: ChallengeCardSlot[];
  statusLabel: string;
  canSubmit: boolean;
  canEdit: boolean;
  submissionState: Exclude<GameSubmissionState, "submitted">;
  outcome: AttemptGameSummary | null;
}

export interface AwaitingShelfEntry {
  challengeId: string;
  jamSlug: string;
  jamTitle: string;
  slots: ChallengeCardSlot[];
  canSubmit: boolean;
  submissionState: GameSubmissionState;
  statusLabel: string;
  statusAt: string | null;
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
  attempts,
  attemptsPage,
  hasNextAttemptsPage,
  awaiting,
  completed,
  dismissalScope,
}: {
  attempts: AttemptShelfEntry[];
  attemptsPage: number;
  hasNextAttemptsPage: boolean;
  awaiting: AwaitingShelfEntry[];
  completed: CompletedShelfEntry[];
  dismissalScope: string;
}) {
  if (attempts.length === 0 && attemptsPage === 1 && awaiting.length === 0 && completed.length === 0) {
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
      {attempts.length > 0 || attemptsPage > 1 ? (
        <section id="attempts" className="shelf-section" aria-labelledby="attempts-title">
          <h2 id="attempts-title">My attempts</h2>
          {attempts.length > 0 ? <div className="shelf-grid">
            {attempts.map((entry) => (
              <article className="shelf-card shelf-card-awaiting" key={entry.jamSlug}>
                <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
                <div className="shelf-thumbnail shelf-thumbnail-empty"><span>{entry.outcome ? entry.outcome.title : "Shared Jam hand"}</span></div>
                <h3><Link href={`/jam/${entry.jamSlug}`}>{entry.jamTitle}</Link></h3>
                <p>{entry.statusLabel}</p>
                <AttemptGameControl jamSlug={entry.jamSlug} canSubmit={entry.canSubmit} canEdit={entry.canEdit} submissionState={entry.submissionState} outcome={entry.outcome} returnTo={attemptsPage === 1 ? "/shelf#attempts" : `/shelf?attempts=${attemptsPage}#attempts`} />
              </article>
            ))}
          </div> : <p className="creator-page-empty">No attempts are on this page.</p>}
          {attemptsPage > 1 || hasNextAttemptsPage ? (
            <nav className="jamverse-pagination" aria-label="Attempt pages">
              {attemptsPage > 1 ? <Link className="secondary-action" href={attemptsPage === 2 ? "/shelf#attempts" : `/shelf?attempts=${attemptsPage - 1}#attempts`}>Previous</Link> : <span />}
              <span>Page {attemptsPage}</span>
              {hasNextAttemptsPage && attemptsPage < 209 ? <Link className="secondary-action" href={`/shelf?attempts=${attemptsPage + 1}#attempts`}>Next</Link> : <span />}
            </nav>
          ) : null}
        </section>
      ) : null}

      {awaiting.length > 0 ? (
        <section className="shelf-section" aria-labelledby="awaiting-title">
          <h2 id="awaiting-title">Jams without a Game</h2>
          <div className="shelf-grid">
            {awaiting.map((entry) => (
              <article className="shelf-card shelf-card-awaiting" key={entry.challengeId}>
                <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
                <div className="shelf-thumbnail shelf-thumbnail-empty">
                  <span>{entry.canSubmit ? "Add your finished Game" : entry.submissionState === "closed" ? "No Game submitted" : "Submission not open"}</span>
                </div>
                <h3><Link href={`/jam/${entry.jamSlug}`}>{entry.jamTitle}</Link></h3>
                <p>{entry.statusAt ? <LocalDateTime prefix={`${entry.statusLabel} `} value={entry.statusAt} /> : entry.statusLabel}</p>
                {entry.canSubmit ? <GameSubmissionGate
                  challengeId={entry.challengeId}
                  jamSlug={entry.jamSlug}
                  jamTitle={entry.jamTitle}
                  eligible
                  automatic={false}
                  dismissalScope={dismissalScope}
                  minimumCompletedOn={entry.minimumCompletedOn}
                /> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {completed.length > 0 ? (
        <section className="shelf-section" aria-labelledby="completed-title">
          <h2 id="completed-title">My Games</h2>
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
