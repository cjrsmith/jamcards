import { LoadingLink as Link } from "@/components/LoadingLink";
import { CompactJamFan } from "@/components/CompactJamFan";
import { LocalDateTime } from "@/components/LocalDateTime";
import { JamverseEntryAction } from "@/components/JamverseEntryAction";
import type { ParticipationContext } from "@/lib/jamAttempts";
import type { JamverseState } from "@/lib/jamverse";
import type { ChallengeCardSlot } from "@/types";

export interface JamverseEntryData {
  jamSlug: string;
  jamTitle: string;
  recipeName: string;
  slots: ChallengeCardSlot[];
  state: JamverseState;
  stateLabel?: string;
  relationship?: string;
  titleHref?: string;
  startsAt: string | null;
  endsAt: string | null;
  gameSlug: string | null;
  gameTitle: string | null;
  completedOn: string | null;
  creator: { handle: string; displayName: string } | null;
  viewerContext?: ParticipationContext | null;
  viewerChallengeId?: string | null;
  showParticipationAction?: boolean;
  continueInConcoct?: boolean;
}

export function JamverseEntry({ entry }: { entry: JamverseEntryData }) {
  return (
    <article className="jamverse-entry" data-state={entry.state}>
      <div className="jamverse-preview">
        <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
      </div>

      <div className="jamverse-identity">
        <div className="jamverse-entry-labels"><span className="jamverse-state">{entry.stateLabel ?? formatState(entry.state)}</span>{entry.relationship ? <span className="jamverse-relationship">{entry.relationship}</span> : null}</div>
        <h2><Link href={entry.titleHref ?? `/jam/${entry.jamSlug}`}>{entry.jamTitle}</Link></h2>
        <p>Recipe · {entry.recipeName}</p>
        {entry.creator ? (
          <Link className="jamverse-creator-link" href={`/creator/${entry.creator.handle}`}>
            By {entry.creator.displayName} · @{entry.creator.handle}
          </Link>
        ) : null}
      </div>

      <div className="jamverse-timing">
        {entry.continueInConcoct ? <><strong>Not started</strong><span>Continue shaping this Jam</span></> : null}
        {entry.state === "upcoming" && entry.startsAt ? (
          <>
            <strong>Starts</strong>
            <LocalDateTime value={entry.startsAt} />
          </>
        ) : null}
        {entry.state === "active" && !entry.continueInConcoct ? (
          entry.endsAt ? (
            <>
              <strong>Time left</strong>
              <LocalDateTime prefix="Ends " value={entry.endsAt} />
            </>
          ) : (
            <><strong>Untimed</strong><span>In progress</span></>
          )
        ) : null}
        {entry.state === "expired" && entry.endsAt ? (
          <>
            <strong>Time expired</strong>
            <LocalDateTime prefix="Ended " value={entry.endsAt} />
          </>
        ) : null}
        {entry.state === "completed" ? (
          <>
            <strong>{entry.gameTitle ? `Game · ${entry.gameTitle}` : "Completed Jam"}</strong>
            {entry.completedOn ? (
              <time dateTime={entry.completedOn}>Completed {formatDate(entry.completedOn)}</time>
            ) : null}
          </>
        ) : null}
      </div>

      {entry.continueInConcoct ? <div className="jamverse-entry-action"><Link className="secondary-action" href="/concoct">Continue in Concoct</Link></div> : entry.showParticipationAction ? <JamverseEntryAction jamSlug={entry.jamSlug} jamTitle={entry.jamTitle} state={entry.state} challengeId={entry.viewerChallengeId ?? null} initialContext={entry.viewerContext ?? null} /> : null}
    </article>
  );
}

function formatState(state: JamverseState) {
  return state.charAt(0).toUpperCase() + state.slice(1);
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
