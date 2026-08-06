import { parseChallengeTimer, type ChallengeTimer } from "@/lib/challengeTimer";
import type { GameSubmissionState } from "@/lib/gameSubmission";

export type ParticipationState = "sign_in" | "host" | "available" | "joined" | "left" | "unavailable";

export interface ParticipationContext {
  state: ParticipationState;
  canLeave: boolean;
  canSubmit: boolean;
  canEdit: boolean;
  hasOutcome: boolean;
  submissionState: Exclude<GameSubmissionState, "submitted">;
  minimumCompletedOn: string | null;
  evaluatedAt: string;
  nextBoundaryAt: string | null;
}

export interface AttemptGameSummary {
  slug: string;
  title: string;
  completedOn: string;
  thumbnailUrl: string | null;
  submittedAt: string;
  published: boolean;
  publicationIntent: boolean;
  moderationStatus: "visible" | "blocked";
  contentVersion: number;
}

export interface JamAttemptRow {
  jamSlug: string;
  jamTitle: string;
  modeId: string;
  cards: unknown;
  timer: ChallengeTimer | null;
  joinedAt: string;
  lifecycle: "upcoming" | "active" | "expired";
  canSubmit: boolean;
  canEdit: boolean;
  submissionState: Exclude<GameSubmissionState, "submitted">;
  minimumCompletedOn: string;
  outcome: AttemptGameSummary | null;
}

export function parseParticipationContext(value: unknown): ParticipationContext | null {
  if (!isRecord(value) || !isState(value.state) || typeof value.can_leave !== "boolean" || typeof value.can_submit !== "boolean" || typeof value.can_edit !== "boolean" || typeof value.has_outcome !== "boolean" || !isSubmissionState(value.submission_state) || !isNullableCalendarDate(value.minimum_completed_on) || !isDate(value.evaluated_at) || !isNullableDate(value.next_boundary_at)) {
    return null;
  }
  return { state: value.state, canLeave: value.can_leave, canSubmit: value.can_submit, canEdit: value.can_edit, hasOutcome: value.has_outcome, submissionState: value.submission_state, minimumCompletedOn: value.minimum_completed_on, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at };
}

export function parseAttemptsPage(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.attempts) || !isDate(value.evaluated_at) || !isNullableDate(value.next_boundary_at)) {
    return null;
  }

  const attempts: JamAttemptRow[] = value.attempts.flatMap((attempt): JamAttemptRow[] => {
    if (
      !isRecord(attempt) || typeof attempt.jam_slug !== "string" ||
      typeof attempt.jam_title !== "string" || typeof attempt.mode_id !== "string" ||
      !Array.isArray(attempt.cards) || !isDate(attempt.joined_at) ||
      !["upcoming", "active", "expired"].includes(String(attempt.lifecycle)) ||
      typeof attempt.can_submit !== "boolean" || typeof attempt.can_edit !== "boolean" ||
      !isSubmissionState(attempt.submission_state) || typeof attempt.minimum_completed_on !== "string"
    ) return [];

    const outcome = parseOutcome(attempt.outcome);
    if (outcome === undefined) return [];

    return [{
      jamSlug: attempt.jam_slug,
      jamTitle: attempt.jam_title,
      modeId: attempt.mode_id,
      cards: attempt.cards,
      timer: parseChallengeTimer(attempt.timer),
      joinedAt: attempt.joined_at,
      lifecycle: attempt.lifecycle as JamAttemptRow["lifecycle"],
      canSubmit: attempt.can_submit,
      canEdit: attempt.can_edit,
      submissionState: attempt.submission_state,
      minimumCompletedOn: attempt.minimum_completed_on,
      outcome,
    }];
  });

  if (attempts.length !== value.attempts.length) return null;
  return { attempts, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at };
}

export function safeReturnPath(value: unknown) {
  if (typeof value !== "string" || value.length > 200 || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const decoded = decodeURIComponent(value);
    if (/[\u0000-\u001f\u007f]/u.test(decoded)) return "/";
    return decoded.startsWith("/") && !decoded.startsWith("//") && !decoded.includes("\\") ? value : "/";
  } catch {
    return "/";
  }
}

function parseOutcome(value: unknown): AttemptGameSummary | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.slug !== "string" || typeof value.title !== "string" ||
    typeof value.completed_on !== "string" || !isNullableString(value.thumbnail_url) ||
    !isDate(value.submitted_at) || typeof value.published !== "boolean" ||
    typeof value.publication_intent !== "boolean" ||
    (value.moderation_status !== "visible" && value.moderation_status !== "blocked") ||
    !Number.isInteger(value.content_version) || Number(value.content_version) < 0) return undefined;
  return { slug: value.slug, title: value.title, completedOn: value.completed_on,
    thumbnailUrl: value.thumbnail_url, submittedAt: value.submitted_at, published: value.published,
    publicationIntent: value.publication_intent, moderationStatus: value.moderation_status,
    contentVersion: value.content_version as number };
}
function isNullableString(value: unknown): value is string | null { return value === null || typeof value === "string"; }
function isState(value: unknown): value is ParticipationState {
  return ["sign_in", "host", "available", "joined", "left", "unavailable"].includes(String(value));
}
function isSubmissionState(value: unknown): value is ParticipationContext["submissionState"] {
  return value === "not_started" || value === "open" || value === "closed";
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(new Date(value).getTime()); }
function isNullableDate(value: unknown): value is string | null { return value === null || isDate(value); }
function isNullableCalendarDate(value: unknown): value is string | null { return value === null || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)); }
