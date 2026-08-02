import { describe, expect, it } from "vitest";
import { accountInitials, getProviderAvatarCandidates, inactiveAccountAvatarPath, isAllowedAccountAvatarPath, isAllowedProviderAvatarUrl, isInactiveAccountAvatarPath, resolveAccountDisplayName, sanitizeAccountName, squareCrop, validateAvatarDimensions, validateAvatarFile } from "@/lib/accountIdentity";

const identities = [
  { provider: "discord", identity_data: { global_name: "Dis Cord", avatar_url: "https://cdn.discordapp.com/avatars/1/a.webp" } },
  { provider: "github", identity_data: { name: "Git Hub", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" } },
  { provider: "google", identity_data: { full_name: "Goo   Gle", picture: "https://lh3.googleusercontent.com/a/example" } },
];

describe("account display names", () => {
  it("uses creator, provider order, email local part, then fallback", () => {
    expect(resolveAccountDisplayName("Saved Creator", identities, "mail@example.com")).toBe("Saved Creator");
    expect(resolveAccountDisplayName(null, identities, "mail@example.com")).toBe("Goo Gle");
    expect(resolveAccountDisplayName(null, [], "mail.box@example.com")).toBe("mail.box");
    expect(resolveAccountDisplayName(null, [], null)).toBe("JamCards player");
  });
  it("rejects oversized, control, and bidi metadata", () => {
    expect(sanitizeAccountName("  Good   Name  ")).toBe("Good Name");
    expect(sanitizeAccountName("bad\nname")).toBeNull();
    expect(sanitizeAccountName("bad\u202ename")).toBeNull();
    expect(sanitizeAccountName("x".repeat(61))).toBeNull();
    expect(sanitizeAccountName({ name: "no" })).toBeNull();
  });
  it("makes one or two initials", () => {
    expect(accountInitials("Cher")).toBe("C");
    expect(accountInitials("Ada Lovelace")).toBe("AL");
    expect(accountInitials("Ada middle Lovelace")).toBe("AL");
    expect(accountInitials(null)).toBe("JP");
  });
});

describe("provider avatars", () => {
  it("orders valid provider candidates deterministically", () => {
    expect(getProviderAvatarCandidates(identities)).toEqual([
      "https://lh3.googleusercontent.com/a/example",
      "https://avatars.githubusercontent.com/u/1?v=4",
      "https://cdn.discordapp.com/avatars/1/a.webp",
    ]);
  });
  it("rejects allowlist and URL parser attacks", () => {
    expect(isAllowedProviderAvatarUrl("https://lh3.googleusercontent.com/a", "google")).toBe(true);
    expect(isAllowedProviderAvatarUrl("https://googleusercontent.com/a", "google")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://googleusercontent.com.evil.test/a", "google")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://avatars.githubusercontent.com.evil.test/a", "github")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://user@avatars.githubusercontent.com/a", "github")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://@avatars.githubusercontent.com/a", "github")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://avatars.githubusercontent.com:443/a", "github")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://cdn.discordapp.com/a#fragment", "discord")).toBe(false);
    expect(isAllowedProviderAvatarUrl("http://cdn.discordapp.com/a", "discord")).toBe(false);
    expect(isAllowedProviderAvatarUrl("https://media.discordapp.net/a", "discord")).toBe(false);
    expect(isAllowedProviderAvatarUrl(`https://cdn.discordapp.com/${"a".repeat(2050)}`, "discord")).toBe(false);
  });
});

describe("account avatar slots", () => {
  const userId = "123e4567-e89b-42d3-a456-426614174000";
  const otherUserId = "223e4567-e89b-42d3-a456-426614174000";

  it("allows only the two deterministic owner slots", () => {
    expect(isAllowedAccountAvatarPath(userId, `${userId}/avatar-a.webp`)).toBe(true);
    expect(isAllowedAccountAvatarPath(userId, `${userId}/avatar-b.webp`)).toBe(true);
    expect(isAllowedAccountAvatarPath(userId, `${otherUserId}/avatar-a.webp`)).toBe(false);
    expect(isAllowedAccountAvatarPath(userId, `${userId}/avatar.webp`)).toBe(false);
    expect(isAllowedAccountAvatarPath(userId, `${userId}/avatar-c.webp`)).toBe(false);
    expect(isAllowedAccountAvatarPath(userId, null)).toBe(false);
  });

  it("rejects the active slot and allows the other bounded slot", () => {
    const slotA = `${userId}/avatar-a.webp`;
    const slotB = `${userId}/avatar-b.webp`;
    expect(isInactiveAccountAvatarPath(userId, slotA, slotA)).toBe(false);
    expect(isInactiveAccountAvatarPath(userId, slotA, slotB)).toBe(true);
    expect(isInactiveAccountAvatarPath(userId, null, slotA)).toBe(true);
    expect(isInactiveAccountAvatarPath(userId, slotA, `${otherUserId}/avatar-b.webp`)).toBe(false);
  });

  it("always selects the inactive slot", () => {
    expect(inactiveAccountAvatarPath(userId, null)).toBe(`${userId}/avatar-a.webp`);
    expect(inactiveAccountAvatarPath(userId, `${userId}/avatar-a.webp`)).toBe(`${userId}/avatar-b.webp`);
    expect(inactiveAccountAvatarPath(userId, `${userId}/avatar-b.webp`)).toBe(`${userId}/avatar-a.webp`);
  });
});

describe("avatar files and crop", () => {
  it("validates source files and dimensions", () => {
    expect(validateAvatarFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateAvatarFile({ type: "image/gif", size: 1024 })).toContain("JPG");
    expect(validateAvatarFile({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toContain("2 MB");
    expect(validateAvatarDimensions(4096, 3906)).toBeNull();
    expect(validateAvatarDimensions(4096, 4096)).toContain("16 megapixels");
    expect(validateAvatarDimensions(0, 10)).toContain("invalid");
  });
  it("calculates a centered square crop", () => {
    expect(squareCrop(800, 600)).toEqual({ sourceX: 100, sourceY: 0, sourceSize: 600, targetSize: 256 });
    expect(squareCrop(400, 900)).toEqual({ sourceX: 0, sourceY: 250, sourceSize: 400, targetSize: 256 });
  });
});
