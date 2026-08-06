import { parseParticipationContext, type ParticipationContext } from "@/lib/jamAttempts";

export interface HomeJam {
  association: "owner" | "joined" | "public";
  challengeId: string | null;
  slug: string;
  title: string;
  modeId: string;
  cards: unknown[];
  discardedCards: unknown[];
  timer: unknown;
  status: "current" | "finalised";
  rerollsRemaining: number;
  version: number;
  submissionsCloseAtDeadline: boolean;
  submissionPolicyConfigured: boolean;
  directoryState: "active" | "expired";
  participationContext: ParticipationContext | null;
}

export function parseHomeJamPage(value: unknown): { jam: HomeJam | null; evaluatedAt: string; nextBoundaryAt: string | null } | null {
  if (!isRecord(value) || !isDate(value.evaluated_at) || !isNullableDate(value.next_boundary_at)) return null;
  if (value.jam === null) return { jam: null, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at };
  if (!isRecord(value.jam)) return null;
  const jam = value.jam;
  if ((jam.association !== "owner" && jam.association !== "joined" && jam.association !== "public") || !isNullableString(jam.challenge_id) || typeof jam.slug !== "string" || typeof jam.title !== "string" || typeof jam.mode_id !== "string" || !Array.isArray(jam.cards) || !Array.isArray(jam.discarded_cards) || (jam.status !== "current" && jam.status !== "finalised") || !Number.isInteger(jam.rerolls_remaining) || !Number.isInteger(jam.version) || typeof jam.submissions_close_at_deadline !== "boolean" || typeof jam.submission_policy_configured !== "boolean" || (jam.directory_state !== "active" && jam.directory_state !== "expired")) return null;
  const context = jam.participation_context === null ? null : parseParticipationContext(jam.participation_context);
  if (jam.participation_context !== null && !context) return null;
  return { jam: { association: jam.association, challengeId: jam.challenge_id, slug: jam.slug, title: jam.title, modeId: jam.mode_id, cards: jam.cards, discardedCards: jam.discarded_cards, timer: jam.timer, status: jam.status, rerollsRemaining: jam.rerolls_remaining as number, version: jam.version as number, submissionsCloseAtDeadline: jam.submissions_close_at_deadline, submissionPolicyConfigured: jam.submission_policy_configured, directoryState: jam.directory_state, participationContext: context }, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at };
}

function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(new Date(value).getTime()); }
function isNullableDate(value: unknown): value is string | null { return value === null || isDate(value); }
function isNullableString(value: unknown): value is string | null { return value === null || typeof value === "string"; }
