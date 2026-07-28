export function normalizeJamTitle(requestedTitle: unknown, fallbackTitle: string) {
  if (typeof requestedTitle !== "string") {
    return { ok: false as const, message: "The Jam name is invalid." };
  }

  const title = requestedTitle.trim() || fallbackTitle;

  if (title.length > 80 || /[\u0000-\u001f\u007f\u2028\u2029]/.test(title)) {
    return { ok: false as const, message: "Jam names must be 80 characters or fewer." };
  }

  return { ok: true as const, title };
}
