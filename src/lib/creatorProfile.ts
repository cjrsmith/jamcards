import { isJamverseState, type JamverseState } from "@/lib/jamverse";

export interface CreatorProfile {
  handle: string;
  displayName: string;
  bio: string;
  publishedAt: string | null;
  unpublishedAt: string | null;
  moderationStatus: "visible" | "blocked";
  handleLocked: boolean;
}

export interface CreatorProfileInput {
  handle: unknown;
  displayName: unknown;
  bio: unknown;
}

export type CreatorProfileErrors = Partial<Record<"handle" | "displayName" | "bio" | "form", string>>;

export interface PublicCreatorJam {
  jam_slug: string;
  jam_title: string;
  mode_id: string;
  cards: unknown;
  starts_at: string | null;
  ends_at: string | null;
  directory_state: Extract<JamverseState, "active" | "upcoming">;
}

export interface PublicCreatorGame {
  game_slug: string;
  game_title: string;
  completed_on: string;
  game_published_at: string;
  jam_slug: string;
  jam_title: string;
  mode_id: string;
  cards: unknown;
}

export interface PublicCreatorPage {
  profile: Pick<CreatorProfile, "handle" | "displayName" | "bio">;
  currentJams: PublicCreatorJam[];
  completedGames: PublicCreatorGame[];
  hasMoreJams: boolean;
  hasMoreGames: boolean;
  evaluatedAt: string;
  nextBoundaryAt: string | null;
}

const reservedHandles = new Set([
  "admin", "api", "auth", "creator", "creators", "game", "games",
  "jam", "jams", "jamcards", "jamverse", "owner", "profile",
  "settings", "shelf", "signin", "signup", "support",
]);
const bidiOrSeparator = /[\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

export function validateCreatorProfile(input: CreatorProfileInput) {
  const handle = typeof input.handle === "string" ? input.handle.trim().toLowerCase() : "";
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  const bio = typeof input.bio === "string" ? input.bio.trim() : "";
  const errors: CreatorProfileErrors = {};

  if (
    !/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(handle) ||
    handle.includes("--") ||
    reservedHandles.has(handle)
  ) {
    errors.handle = "Use 3-30 lowercase letters, numbers, or single hyphens.";
  }

  if (
    displayName.length < 1 ||
    displayName.length > 60 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(displayName) ||
    bidiOrSeparator.test(displayName)
  ) {
    errors.displayName = "Use 1-60 plain-text characters.";
  }

  const bioWithoutAllowedWhitespace = bio.replace(/[\n\t]/g, "");
  if (
    bio.length > 280 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(bioWithoutAllowedWhitespace) ||
    bidiOrSeparator.test(bio)
  ) {
    errors.bio = "Use up to 280 plain-text characters.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false as const, errors };
  }

  return { ok: true as const, value: { handle, displayName, bio } };
}

export function parseCreatorProfile(value: unknown): CreatorProfile | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.handle !== "string" ||
    typeof value.display_name !== "string" ||
    !isNullableString(value.bio) ||
    !isNullableDateString(value.published_at) ||
    !isNullableDateString(value.unpublished_at) ||
    (value.moderation_status !== "visible" && value.moderation_status !== "blocked") ||
    typeof value.handle_locked !== "boolean"
  ) {
    return null;
  }

  return {
    handle: value.handle,
    displayName: value.display_name,
    bio: value.bio ?? "",
    publishedAt: value.published_at,
    unpublishedAt: value.unpublished_at,
    moderationStatus: value.moderation_status,
    handleLocked: value.handle_locked,
  };
}

export function parsePublicCreatorPage(value: unknown): PublicCreatorPage | null {
  if (!isRecord(value) || !isRecord(value.profile)) {
    return null;
  }

  const profile = value.profile;
  if (
    typeof profile.handle !== "string" ||
    typeof profile.display_name !== "string" ||
    !isNullableString(profile.bio) ||
    !Array.isArray(value.current_jams) ||
    !Array.isArray(value.completed_games) ||
    typeof value.current_jams_has_more !== "boolean" ||
    typeof value.completed_games_has_more !== "boolean" ||
    !isDateString(value.evaluated_at) ||
    !isNullableDateString(value.next_boundary_at)
  ) {
    return null;
  }

  const currentJams = value.current_jams.flatMap(parsePublicJam);
  const completedGames = value.completed_games.flatMap(parsePublicGame);

  if (currentJams.length !== value.current_jams.length || completedGames.length !== value.completed_games.length) {
    return null;
  }

  return {
    profile: {
      handle: profile.handle,
      displayName: profile.display_name,
      bio: profile.bio ?? "",
    },
    currentJams,
    completedGames,
    hasMoreJams: value.current_jams_has_more,
    hasMoreGames: value.completed_games_has_more,
    evaluatedAt: value.evaluated_at,
    nextBoundaryAt: value.next_boundary_at,
  };
}

function parsePublicJam(value: unknown): PublicCreatorJam[] {
  if (
    !isRecord(value) ||
    typeof value.jam_slug !== "string" ||
    typeof value.jam_title !== "string" ||
    typeof value.mode_id !== "string" ||
    !Array.isArray(value.cards) ||
    !isNullableDateString(value.starts_at) ||
    !isNullableDateString(value.ends_at) ||
    !isJamverseState(value.directory_state) ||
    !["active", "upcoming"].includes(value.directory_state)
  ) {
    return [];
  }

  return [value as unknown as PublicCreatorJam];
}

function parsePublicGame(value: unknown): PublicCreatorGame[] {
  if (
    !isRecord(value) ||
    typeof value.game_slug !== "string" ||
    typeof value.game_title !== "string" ||
    typeof value.completed_on !== "string" ||
    !isDateString(value.game_published_at) ||
    typeof value.jam_slug !== "string" ||
    typeof value.jam_title !== "string" ||
    typeof value.mode_id !== "string" ||
    !Array.isArray(value.cards)
  ) {
    return [];
  }

  return [value as unknown as PublicCreatorGame];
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
