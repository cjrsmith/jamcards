import { getRecipeById } from "@/data/recipes";
import { parseParticipationContext, type ParticipationContext } from "@/lib/jamAttempts";

export const jamverseStates = ["upcoming", "active", "expired", "completed"] as const;
export type JamverseState = (typeof jamverseStates)[number];
export type JamverseFilter = JamverseState | "mine";
export const maxJamversePage = 417;

export interface JamverseQuery {
  state: JamverseFilter | null;
  recipeId: string | null;
  page: number;
}

export function normalizeJamverseQuery(values: Record<string, string | string[] | undefined>): JamverseQuery {
  const requestedState = firstValue(values.state);
  const requestedRecipe = firstValue(values.recipe);
  const requestedPage = Number(firstValue(values.page));

  return {
    state: requestedState === "mine" || isJamverseState(requestedState) ? requestedState : null,
    recipeId: requestedRecipe && getRecipeById(requestedRecipe) ? requestedRecipe : null,
    page: Number.isInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, maxJamversePage)
      : 1,
  };
}

export function buildJamverseHref(
  current: JamverseQuery,
  changes: Partial<JamverseQuery>,
) {
  const next = { ...current, ...changes };
  const params = new URLSearchParams();

  if (next.state) {
    params.set("state", next.state);
  }

  if (next.recipeId) {
    params.set("recipe", next.recipeId);
  }

  if (next.page > 1) {
    params.set("page", String(next.page));
  }

  const query = params.toString();
  return query ? `/jamverse?${query}` : "/jamverse";
}

export function isJamverseState(value: unknown): value is JamverseState {
  return typeof value === "string" && jamverseStates.includes(value as JamverseState);
}

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export interface JamverseCreator {
  handle: string;
  display_name: string;
}

export interface JamverseDirectoryRow {
  jam_slug: string;
  jam_title: string;
  mode_id: string;
  cards: unknown;
  starts_at: string | null;
  ends_at: string | null;
  directory_state: JamverseState;
  game_slug: string | null;
  game_title: string | null;
  game_completed_on: string | null;
  game_published_at: string | null;
  creator: JamverseCreator | null;
}

export interface JamversePagePayload {
  entries: JamverseDirectoryRow[];
  evaluated_at: string;
  next_boundary_at: string | null;
}

export interface JamverseViewerContextRow {
  jamSlug: string;
  challengeId: string | null;
  context: ParticipationContext;
}

export interface MyJamverseRow {
  association: "owner" | "joined";
  challenge_id: string | null;
  jam_slug: string;
  jam_title: string;
  mode_id: string;
  cards: unknown[];
  timer: unknown;
  status: "current" | "finalised";
  current: boolean;
  directory_state: JamverseState;
  context: ParticipationContext | null;
}

export function parseMyJamversePage(value: unknown): { entries: MyJamverseRow[]; evaluatedAt: string; nextBoundaryAt: string | null } | null {
  if (!isRecord(value) || !Array.isArray(value.entries) || !isDateString(value.evaluated_at) || !isNullableDateString(value.next_boundary_at)) return null;
  const entries = value.entries.flatMap((entry): MyJamverseRow[] => {
    if (!isRecord(entry) || (entry.association !== "owner" && entry.association !== "joined") || !isNullableString(entry.challenge_id) || typeof entry.jam_slug !== "string" || typeof entry.jam_title !== "string" || typeof entry.mode_id !== "string" || !Array.isArray(entry.cards) || (entry.status !== "current" && entry.status !== "finalised") || typeof entry.current !== "boolean" || !isJamverseState(entry.directory_state)) return [];
    const context = entry.context === null ? null : parseParticipationContext(entry.context);
    if (entry.context !== null && !context) return [];
    return [{ association: entry.association, challenge_id: entry.challenge_id, jam_slug: entry.jam_slug, jam_title: entry.jam_title, mode_id: entry.mode_id, cards: entry.cards, timer: entry.timer, status: entry.status, current: entry.current, directory_state: entry.directory_state, context }];
  });
  return entries.length === value.entries.length ? { entries, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at } : null;
}

export function parseJamverseViewerContexts(value: unknown): JamverseViewerContextRow[] | null {
  if (!isRecord(value) || !Array.isArray(value.entries)) return null;
  const entries = value.entries.flatMap((entry): JamverseViewerContextRow[] => {
    if (!isRecord(entry) || typeof entry.jam_slug !== "string" || !isNullableString(entry.challenge_id)) return [];
    const context = parseParticipationContext(entry.context);
    return context ? [{ jamSlug: entry.jam_slug, challengeId: entry.challenge_id, context }] : [];
  });
  return entries.length === value.entries.length ? entries : null;
}

export function parseJamversePagePayload(value: unknown): JamversePagePayload | null {
  if (!isRecord(value) || !Array.isArray(value.entries)) {
    return null;
  }

  if (!isDateString(value.evaluated_at) || !isNullableDateString(value.next_boundary_at)) {
    return null;
  }

  const entries = value.entries.flatMap((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry.jam_slug !== "string" ||
      typeof entry.jam_title !== "string" ||
      typeof entry.mode_id !== "string" ||
      !Array.isArray(entry.cards) ||
      !isNullableDateString(entry.starts_at) ||
      !isNullableDateString(entry.ends_at) ||
      !isJamverseState(entry.directory_state) ||
      !isNullableString(entry.game_slug) ||
      !isNullableString(entry.game_title) ||
      !isNullableString(entry.game_completed_on) ||
      !isNullableDateString(entry.game_published_at) ||
      !isNullableCreator(entry.creator)
    ) {
      return [];
    }

    return [{
      jam_slug: entry.jam_slug,
      jam_title: entry.jam_title,
      mode_id: entry.mode_id,
      cards: entry.cards,
      starts_at: entry.starts_at,
      ends_at: entry.ends_at,
      directory_state: entry.directory_state,
      game_slug: entry.game_slug,
      game_title: entry.game_title,
      game_completed_on: entry.game_completed_on,
      game_published_at: entry.game_published_at,
      creator: entry.creator,
    }];
  });

  if (entries.length !== value.entries.length) {
    return null;
  }

  return {
    entries,
    evaluated_at: value.evaluated_at,
    next_boundary_at: value.next_boundary_at,
  };
}

function isNullableCreator(value: unknown): value is JamverseCreator | null {
  return value === null || (
    isRecord(value) &&
    typeof value.handle === "string" &&
    typeof value.display_name === "string"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(new Date(value).getTime());
}

function isNullableDateString(value: unknown): value is string | null {
  return value === null || isDateString(value);
}
