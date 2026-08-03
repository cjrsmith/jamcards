import { LoadingLink as Link } from "@/components/LoadingLink";
import { CompactJamFan } from "@/components/CompactJamFan";
import type { JamverseState } from "@/lib/jamverse";
import type { ChallengeCardSlot } from "@/types";

export interface JamverseEntryData {
  jamSlug: string;
  jamTitle: string;
  recipeName: string;
  slots: ChallengeCardSlot[];
  state: JamverseState;
  startsAt: string | null;
  endsAt: string | null;
  gameSlug: string | null;
  gameTitle: string | null;
  completedOn: string | null;
  creator: { handle: string; displayName: string } | null;
}

export function JamverseEntry({ entry }: { entry: JamverseEntryData }) {
  const destination = entry.gameSlug
    ? `/game/${entry.gameSlug}`
    : `/jam/${entry.jamSlug}`;
  const linkLabel = entry.gameSlug ? "View game" : "View Jam";

  return (
    <article className="jamverse-entry" data-state={entry.state}>
      <div className="jamverse-preview">
        <CompactJamFan slots={entry.slots} jamTitle={entry.jamTitle} />
      </div>

      <div className="jamverse-identity">
        <span className="jamverse-state">{formatState(entry.state)}</span>
        <h2>{entry.jamTitle}</h2>
        <p>Recipe · {entry.recipeName}</p>
        {entry.creator ? (
          <Link className="jamverse-creator-link" href={`/creator/${entry.creator.handle}`}>
            By {entry.creator.displayName} · @{entry.creator.handle}
          </Link>
        ) : null}
      </div>

      <div className="jamverse-timing">
        {entry.state === "upcoming" && entry.startsAt ? (
          <>
            <strong>Starts</strong>
            <time dateTime={entry.startsAt}>{formatDateTime(entry.startsAt)}</time>
          </>
        ) : null}
        {entry.state === "active" ? (
          entry.endsAt ? (
            <>
              <strong>Time left</strong>
              <time dateTime={entry.endsAt}>Ends {formatDateTime(entry.endsAt)}</time>
            </>
          ) : (
            <><strong>Untimed</strong><span>In progress</span></>
          )
        ) : null}
        {entry.state === "expired" && entry.endsAt ? (
          <>
            <strong>Time expired</strong>
            <time dateTime={entry.endsAt}>Ended {formatDateTime(entry.endsAt)}</time>
          </>
        ) : null}
        {entry.state === "completed" ? (
          <>
            <strong>Game · {entry.gameTitle}</strong>
            {entry.completedOn ? (
              <time dateTime={entry.completedOn}>Completed {formatDate(entry.completedOn)}</time>
            ) : null}
          </>
        ) : null}
      </div>

      <Link className="secondary-action jamverse-entry-link" href={destination}>
        {linkLabel}
      </Link>
    </article>
  );
}

function formatState(state: JamverseState) {
  return state.charAt(0).toUpperCase() + state.slice(1);
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
