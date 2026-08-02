export const ACCOUNT_AVATAR_BUCKET = "account-avatars";
export const MAX_AVATAR_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_AVATAR_DIMENSION = 4096;
export const MAX_AVATAR_PIXELS = 16_000_000;
export const ACCOUNT_AVATAR_SIZE = 256;
export const ACCOUNT_AVATAR_SLOT_NAMES = ["avatar-a.webp", "avatar-b.webp"] as const;

export type AccountProvider = "google" | "github" | "discord";
export interface AccountIdentityLike {
  provider?: string;
  identity_data?: unknown;
}
export interface AccountAvatarProfile {
  avatarPath: string | null;
  avatarUpdatedAt: string | null;
}

const providerOrder: AccountProvider[] = ["google", "github", "discord"];
const providerNameFields: Record<AccountProvider, string[]> = {
  google: ["full_name", "name", "given_name"],
  github: ["full_name", "name", "user_name", "preferred_username"],
  discord: ["global_name", "full_name", "name", "username"],
};
const providerAvatarFields = ["avatar_url", "picture"];
const unsafeText = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

export function sanitizeAccountName(value: unknown): string | null {
  if (typeof value !== "string" || unsafeText.test(value)) return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized && Array.from(normalized).length <= 60 ? normalized : null;
}

export function resolveAccountDisplayName(
  savedCreatorDisplayName: unknown,
  identities: AccountIdentityLike[] | null | undefined,
  email: unknown,
): string {
  const saved = sanitizeAccountName(savedCreatorDisplayName);
  if (saved) return saved;
  for (const provider of providerOrder) {
    for (const identity of identities ?? []) {
      if (identity.provider !== provider || !isRecord(identity.identity_data)) continue;
      for (const field of providerNameFields[provider]) {
        const candidate = sanitizeAccountName(identity.identity_data[field]);
        if (candidate) return candidate;
      }
    }
  }
  if (typeof email === "string") {
    const at = email.indexOf("@");
    const localPart = sanitizeAccountName(at > 0 ? email.slice(0, at) : "");
    if (localPart) return localPart;
  }
  return "JamCards player";
}

export function getProviderAvatarCandidates(identities: AccountIdentityLike[] | null | undefined): string[] {
  const candidates: string[] = [];
  for (const provider of providerOrder) {
    for (const identity of identities ?? []) {
      if (identity.provider !== provider || !isRecord(identity.identity_data)) continue;
      for (const field of providerAvatarFields) {
        const value = identity.identity_data[field];
        if (typeof value === "string" && isAllowedProviderAvatarUrl(value, provider) && !candidates.includes(value.trim())) {
          candidates.push(value.trim());
        }
      }
    }
  }
  return candidates;
}

export function isAllowedProviderAvatarUrl(value: unknown, provider: AccountProvider): boolean {
  if (typeof value !== "string") return false;
  if (value.length > 2048) return false;
  const candidate = value.trim();
  if (!candidate || !candidate.startsWith("https://")) return false;
  const authority = candidate.slice("https://".length).split(/[/?#]/, 1)[0];
  if (!authority || authority.includes(":") || authority.includes("@")) return false;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return false;
    const hostname = url.hostname.toLowerCase();
    if (provider === "google") return hostname.endsWith(".googleusercontent.com");
    if (provider === "github") return hostname === "avatars.githubusercontent.com";
    return hostname === "cdn.discordapp.com";
  } catch {
    return false;
  }
}

export function accountInitials(value: unknown): string {
  const name = sanitizeAccountName(value) ?? "JamCards player";
  const words = name.split(" ").filter(Boolean);
  const first = firstCharacter(words[0]);
  const second = words.length > 1 ? firstCharacter(words[words.length - 1]) : "";
  return firstCharacter(first.toLocaleUpperCase()) + (second ? firstCharacter(second.toLocaleUpperCase()) : "");
}

export function accountAvatarPaths(userId: string): [string, string] {
  return [`${userId}/${ACCOUNT_AVATAR_SLOT_NAMES[0]}`, `${userId}/${ACCOUNT_AVATAR_SLOT_NAMES[1]}`];
}

export function isAllowedAccountAvatarPath(userId: string, path: unknown): path is string {
  if (typeof path !== "string") return false;
  const [slotA, slotB] = accountAvatarPaths(userId);
  return path === slotA || path === slotB;
}

export function isInactiveAccountAvatarPath(userId: string, currentPath: string | null, path: unknown): path is string {
  return isAllowedAccountAvatarPath(userId, path) && path !== currentPath;
}

export function inactiveAccountAvatarPath(userId: string, currentPath: string | null): string {
  const [slotA, slotB] = accountAvatarPaths(userId);
  return currentPath === slotA ? slotB : slotA;
}

export function validateAvatarFile(file: { type: string; size: number }): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Choose a JPG, PNG, or WebP image.";
  if (!Number.isFinite(file.size) || file.size <= 0) return "The selected image is empty or invalid.";
  if (file.size > MAX_AVATAR_FILE_BYTES) return "Choose an image no larger than 2 MB.";
  return null;
}

export function validateAvatarDimensions(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return "The selected image has invalid dimensions.";
  if (width > MAX_AVATAR_DIMENSION || height > MAX_AVATAR_DIMENSION || width * height > MAX_AVATAR_PIXELS) {
    return "Choose an image no larger than 4096 x 4096 or 16 megapixels.";
  }
  return null;
}

export function squareCrop(width: number, height: number, target = ACCOUNT_AVATAR_SIZE) {
  const size = Math.min(width, height);
  return { sourceX: (width - size) / 2, sourceY: (height - size) / 2, sourceSize: size, targetSize: target };
}

export function versionAccountAvatarUrl(url: string, avatarUpdatedAt: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(avatarUpdatedAt)}`;
}

export function parseAccountAvatarProfile(value: unknown): AccountAvatarProfile | null {
  if (!isRecord(value)) return null;
  const path = value.avatar_path;
  const updatedAt = value.avatar_updated_at;
  if (!(path === null || typeof path === "string") || !(updatedAt === null || typeof updatedAt === "string")) return null;
  if ((path === null) !== (updatedAt === null)) return null;
  return { avatarPath: path, avatarUpdatedAt: updatedAt };
}

function firstCharacter(value: string) { return Array.from(value)[0] ?? "J"; }
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
