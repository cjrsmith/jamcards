export interface PublicGamePageData {
  gameKind: "host" | "participant";
  gameSlug: string;
  gameTitle: string;
  gameUrl: string;
  sourceUrl: string | null;
  completedOn: string;
  description: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  jamSlug: string;
  jamTitle: string;
  modeId: string;
  cards: unknown;
  creator: { handle: string; displayName: string } | null;
}

export function parsePublicGamePage(value: unknown): PublicGamePageData | null {
  if (!isRecord(value) || (value.game_kind !== "host" && value.game_kind !== "participant") ||
    typeof value.game_slug !== "string" || typeof value.game_title !== "string" ||
    typeof value.game_url !== "string" || !isNullableString(value.source_url) ||
    typeof value.completed_on !== "string" || typeof value.description !== "string" ||
    !isNullableString(value.thumbnail_url) || !isDate(value.published_at) ||
    typeof value.jam_slug !== "string" || typeof value.jam_title !== "string" ||
    typeof value.mode_id !== "string" || !Array.isArray(value.cards) || !isNullableCreator(value.creator)) return null;
  return {
    gameKind: value.game_kind, gameSlug: value.game_slug, gameTitle: value.game_title,
    gameUrl: value.game_url, sourceUrl: value.source_url, completedOn: value.completed_on,
    description: value.description, thumbnailUrl: value.thumbnail_url, publishedAt: value.published_at,
    jamSlug: value.jam_slug, jamTitle: value.jam_title, modeId: value.mode_id, cards: value.cards,
    creator: value.creator ? { handle: value.creator.handle, displayName: value.creator.display_name } : null,
  };
}

export interface CreatorAttemptGame {
  game_slug: string; game_title: string; completed_on: string; game_published_at: string;
  jam_slug: string; jam_title: string; mode_id: string; cards: unknown;
}

export function parseCreatorAttemptGames(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.games) || typeof value.has_more !== "boolean") return null;
  const games = value.games.flatMap((game): CreatorAttemptGame[] => {
    if (!isRecord(game) || typeof game.game_slug !== "string" || typeof game.game_title !== "string" ||
      typeof game.completed_on !== "string" || !isDate(game.game_published_at) ||
      typeof game.jam_slug !== "string" || typeof game.jam_title !== "string" ||
      typeof game.mode_id !== "string" || !Array.isArray(game.cards)) return [];
    return [game as unknown as CreatorAttemptGame];
  });
  return games.length === value.games.length ? { games, hasMore: value.has_more } : null;
}

function isNullableCreator(value: unknown): value is { handle: string; display_name: string } | null {
  return value === null || (isRecord(value) && typeof value.handle === "string" && typeof value.display_name === "string");
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isNullableString(value: unknown): value is string | null { return value === null || typeof value === "string"; }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(new Date(value).getTime()); }
