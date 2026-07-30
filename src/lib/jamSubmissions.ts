export const maxSubmissionPage = 357_913_942;

export function normalizeSubmissionPage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const requested = Number(raw);
  const page = Number.isInteger(requested) && requested > 0 ? Math.min(requested, maxSubmissionPage) : 1;
  const canonical = !Array.isArray(value) && (raw === undefined || (page > 1 && raw === String(page)));
  return { page, canonical };
}

export function jamSubmissionPageHref(slug: string, page: number) {
  return page > 1 ? "/jam/" + slug + "?submissions=" + page + "#submissions" : "/jam/" + slug + "#submissions";
}

export interface PublicJamSubmission {
  gameKind: "host" | "participant";
  gameSlug: string;
  gameTitle: string;
  completedOn: string;
  publishedAt: string;
  creator: { handle: string; displayName: string } | null;
}

export interface PublicJamSubmissionsPage {
  submissions: PublicJamSubmission[];
  hasMore: boolean;
}

export function parsePublicJamSubmissions(value: unknown): PublicJamSubmissionsPage | null {
  if (!isRecord(value) || !Array.isArray(value.submissions) || typeof value.has_more !== "boolean") return null;
  const submissions = value.submissions.flatMap((submission): PublicJamSubmission[] => {
    if (!isRecord(submission) || (submission.game_kind !== "host" && submission.game_kind !== "participant") ||
      typeof submission.game_slug !== "string" || typeof submission.game_title !== "string" ||
      !isCalendarDate(submission.completed_on) || !isDate(submission.published_at) ||
      !isNullableCreator(submission.creator)) return [];
    return [{
      gameKind: submission.game_kind,
      gameSlug: submission.game_slug,
      gameTitle: submission.game_title,
      completedOn: submission.completed_on,
      publishedAt: submission.published_at,
      creator: submission.creator ? {
        handle: submission.creator.handle,
        displayName: submission.creator.display_name,
      } : null,
    }];
  });
  return submissions.length === value.submissions.length ? { submissions, hasMore: value.has_more } : null;
}

function isNullableCreator(value: unknown): value is { handle: string; display_name: string } | null {
  return value === null || (isRecord(value) && typeof value.handle === "string" && typeof value.display_name === "string");
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(new Date(value).getTime()); }
function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
