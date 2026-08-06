export interface MyGameRow {
  kind: "host" | "participant";
  slug: string;
  title: string;
  completedOn: string;
  thumbnailUrl: string | null;
  jamSlug: string;
  jamTitle: string;
  modeId: string;
  cards: unknown[];
}

export function parseMyGamesPage(value: unknown): { games: MyGameRow[]; evaluatedAt: string; nextBoundaryAt: string | null } | null {
  if (!isRecord(value) || !Array.isArray(value.games) || !isDate(value.evaluated_at) || !isNullableDate(value.next_boundary_at)) return null;
  const games = value.games.flatMap((game): MyGameRow[] => {
    if (!isRecord(game) || (game.game_kind !== "host" && game.game_kind !== "participant") || typeof game.game_slug !== "string" || typeof game.game_title !== "string" || typeof game.completed_on !== "string" || !isNullableString(game.thumbnail_url) || typeof game.jam_slug !== "string" || typeof game.jam_title !== "string" || typeof game.mode_id !== "string" || !Array.isArray(game.cards)) return [];
    return [{ kind: game.game_kind, slug: game.game_slug, title: game.game_title, completedOn: game.completed_on, thumbnailUrl: game.thumbnail_url, jamSlug: game.jam_slug, jamTitle: game.jam_title, modeId: game.mode_id, cards: game.cards }];
  });
  return games.length === value.games.length ? { games, evaluatedAt: value.evaluated_at, nextBoundaryAt: value.next_boundary_at } : null;
}

function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isDate(value: unknown): value is string { return typeof value === "string" && !Number.isNaN(new Date(value).getTime()); }
function isNullableDate(value: unknown): value is string | null { return value === null || isDate(value); }
function isNullableString(value: unknown): value is string | null { return value === null || typeof value === "string"; }
