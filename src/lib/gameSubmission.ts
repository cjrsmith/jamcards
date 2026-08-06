export interface GameSubmissionInput {
  title: string;
  gameUrl: string;
  sourceUrl: string;
  completedOn: string;
  description: string;
  thumbnailUrl: string;
}

export type GameSubmissionValidation =
  | { ok: true; value: GameSubmissionInput }
  | { ok: false; errors: Record<string, string> };

export function validateGameSubmission(
  input: Record<string, unknown>,
  today = new Date().toISOString().slice(0, 10),
): GameSubmissionValidation {
  const title = normalizeText(input.title);
  const gameUrl = normalizeText(input.gameUrl);
  const sourceUrl = normalizeText(input.sourceUrl);
  const completedOn = normalizeText(input.completedOn);
  const description = normalizeDescription(input.description);
  const thumbnailUrl = normalizeText(input.thumbnailUrl);
  const errors: Record<string, string> = {};

  if (!title || countCodePoints(title) > 120 || hasUnsafeText(title)) {
    errors.title = "Enter a title of 120 characters or fewer.";
  }

  const normalizedGameUrl = validateHttpsUrl(gameUrl);
  if (!normalizedGameUrl) {
    errors.gameUrl = "Enter a valid HTTPS game or project URL.";
  }

  const normalizedSourceUrl = sourceUrl ? validateHttpsUrl(sourceUrl) : "";
  if (sourceUrl && !normalizedSourceUrl) {
    errors.sourceUrl = "Enter a valid HTTPS source URL.";
  }

  if (!isCalendarDate(completedOn) || completedOn > today) {
    errors.completedOn = "Choose a valid completion date that is not in the future.";
  }

  if (!description || countCodePoints(description) > 4000 || hasUnsafeText(description, true)) {
    errors.description = "Enter a description of 4,000 characters or fewer.";
  }

  const normalizedThumbnailUrl = thumbnailUrl ? validateThumbnailUrl(thumbnailUrl) : "";
  if (thumbnailUrl && !normalizedThumbnailUrl) {
    errors.thumbnailUrl = "Use an HTTPS image hosted by Itch.io or GitHub.";
  }

  if (Object.keys(errors).length > 0 || !normalizedGameUrl) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title,
      gameUrl: normalizedGameUrl,
      sourceUrl: normalizedSourceUrl ?? "",
      completedOn,
      description,
      thumbnailUrl: normalizedThumbnailUrl ?? "",
    },
  };
}

export type GameSubmissionState = "not_started" | "open" | "closed" | "submitted";

export function getGameSubmissionState(
  status: string,
  timer: { startsAt: string; endsAt: string } | null,
  closesAtDeadline: boolean,
  policyConfigured: boolean,
  hasSubmission: boolean,
  now: Date,
): GameSubmissionState {
  if (status !== "finalised" || hasSubmission) {
    return hasSubmission ? "submitted" : "closed";
  }

  if (!timer) {
    return "open";
  }

  const startsAt = new Date(timer.startsAt);
  const endsAt = new Date(timer.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return "closed";
  if (now < startsAt) return "not_started";
  if (!policyConfigured && now < endsAt) return "not_started";
  return closesAtDeadline && now >= endsAt ? "closed" : "open";
}

export function shouldAutoPromptForGame(
  state: GameSubmissionState,
  timer: { endsAt: string } | null,
  closesAtDeadline: boolean,
  now: Date,
) {
  if (state !== "open" || closesAtDeadline) return false;
  if (!timer) return true;
  const endsAt = new Date(timer.endsAt);
  return !Number.isNaN(endsAt.getTime()) && now >= endsAt;
}

function validateHttpsUrl(value: string) {
  if (!value || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) {
    return null;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.hash ||
      url.search.includes("%") ||
      (url.port && url.port !== "443") ||
      isPrivateHostname(hostname) ||
      hasSecretQueryParameter(url)
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function validateThumbnailUrl(value: string) {
  const normalized = validateHttpsUrl(value);

  if (!normalized) {
    return null;
  }

  const hostname = new URL(normalized).hostname.toLowerCase();
  return hostname.endsWith(".itch.zone") || hostname.endsWith(".githubusercontent.com")
    ? normalized
    : null;
}

function isPrivateHostname(hostname: string) {
  if (
    hostname === "localhost" ||
    hostname.endsWith(".") ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.includes(":")
  ) {
    return true;
  }

  if (hostname === "::1" || hostname === "[::1]") {
    return true;
  }

  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  return (
    parts[0] === 0 ||
    parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
  );
}

function hasSecretQueryParameter(url: URL) {
  const secretNames = ["access_token", "token", "signature", "sig", "api_key", "auth", "x-amz-signature", "x-goog-signature"];
  return [...url.searchParams.keys()].some((key) => secretNames.includes(key.toLowerCase()));
}

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeDescription(value: unknown) {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

function hasUnsafeText(value: string, allowNewlines = false) {
  const pattern = allowNewlines
    ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/
    : /[\u0000-\u001f\u007f\u2028\u2029]/;
  return pattern.test(value);
}

function countCodePoints(value: string) {
  return [...value].length;
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getHostSubmissionErrors(code: unknown): Record<string, string> {
  if (code === "AUTH_REQUIRED") return { form: "Sign in to add a Game." };
  if (code === "JAM_NOT_ELIGIBLE") return { form: "This Jam is no longer eligible for a host Game." };
  if (code === "ATTEMPT_NOT_ELIGIBLE") return { form: "This attempt cannot accept a Game." };
  if (code === "JAM_NOT_STARTED") return { form: "Game submissions open when this Jam starts." };
  if (code === "SUBMISSIONS_CLOSED") return { form: "The submission deadline has passed." };
  if (code === "VERSION_CONFLICT") return { form: "This Game changed elsewhere. Reload it before saving again." };
  if (code === "GAME_NOT_FOUND") return { form: "This Game is not available to edit." };
  if (code === "EXISTING_PRIVATE_GAME") return { form: "You already added a private Game for this Jam. Publish or manage it from My Games." };
  if (code === "INVALID_COMPLETION_DATE") return { completedOn: "Choose a valid completion date." };
  if (code === "COMPLETION_DATE_IN_FUTURE") return { completedOn: "The completion date cannot be in the future." };
  if (code === "COMPLETION_DATE_BEFORE_JAM") return { completedOn: "The completion date cannot be before this Jam started." };
  if (code === "COMPLETION_DATE_BEFORE_ATTEMPT") return { completedOn: "The completion date cannot be before this attempt started." };
  if (code === "INVALID_TITLE") return { title: "Enter a title of 120 characters or fewer." };
  if (code === "INVALID_GAME_URL") return { gameUrl: "Enter a public HTTPS Game or project URL." };
  if (code === "INVALID_SOURCE_URL") return { sourceUrl: "Enter a public HTTPS source URL." };
  if (code === "INVALID_DESCRIPTION") return { description: "Enter a description of 4,000 characters or fewer." };
  if (code === "INVALID_THUMBNAIL_URL") return { thumbnailUrl: "Use an HTTPS image hosted by Itch.io or GitHub." };
  if (code === "THUMBNAIL_NOT_SUPPORTED") return { thumbnailUrl: "Participant Games do not support thumbnails yet." };
  return { form: "The Game could not be added. Please try again." };
}
