import { LoadingLink as Link } from "@/components/LoadingLink";
import { jamSubmissionPageHref, maxSubmissionPage, type PublicJamSubmissionsPage } from "@/lib/jamSubmissions";

export function JamSubmissions({ slug, page, data }: { slug: string; page: number; data: PublicJamSubmissionsPage }) {
  if (data.submissions.length === 0 && page === 1) return null;
  return (
    <section className="jam-submissions" id="submissions" aria-labelledby="submissions-title">
      <header className="jam-submissions-heading">
        <p className="stage-kicker">From this Jam</p>
        <h2 id="submissions-title" tabIndex={-1}>Submissions.</h2>
        <p>Games their creators chose to publish from this hand.</p>
      </header>
      <ul className="jam-submission-grid">
        {data.submissions.map((submission) => (
          <li key={submission.gameSlug}>
            <article className="jam-submission-slip" data-kind={submission.gameKind}>
              <span className="jam-submission-kind">{submission.gameKind === "host" ? "Host Game" : "Participant Game"}</span>
              <h3><Link href={"/game/" + submission.gameSlug}>{submission.gameTitle}</Link></h3>
              {submission.creator ? <p>By <Link href={"/creator/" + submission.creator.handle}>{submission.creator.displayName}</Link></p> : null}
              <time dateTime={submission.completedOn}>Completed {formatDate(submission.completedOn)}</time>
            </article>
          </li>
        ))}
      </ul>
      {page > 1 || data.hasMore ? (
        <nav className="jamverse-pagination" aria-label="Submission pages">
          {page > 1 ? <Link className="secondary-action" href={jamSubmissionPageHref(slug, page - 1)}>Previous</Link> : <span />}
          <span>Page {page}</span>
          {data.hasMore && page < maxSubmissionPage ? <Link className="secondary-action" href={jamSubmissionPageHref(slug, page + 1)}>Next</Link> : <span />}
        </nav>
      ) : null}
    </section>
  );
}

function formatDate(value: string) {
  return new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
