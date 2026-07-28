import { describe, expect, it } from "vitest";
import { normalizeJamTitle } from "./jamTitle";

describe("normalizeJamTitle", () => {
  it("uses the Recipe name when the optional name is blank", () => {
    expect(normalizeJamTitle("   ", "Design Jam")).toEqual({
      ok: true,
      title: "Design Jam",
    });
  });

  it("trims a custom Jam name", () => {
    expect(normalizeJamTitle("  One Button Weekend  ", "Tiny Jam")).toEqual({
      ok: true,
      title: "One Button Weekend",
    });
  });

  it("rejects long or control-character names", () => {
    expect(normalizeJamTitle("x".repeat(81), "Tiny Jam").ok).toBe(false);
    expect(normalizeJamTitle("Bad\nName", "Tiny Jam").ok).toBe(false);
    expect(normalizeJamTitle("Bad\u2028Name", "Tiny Jam").ok).toBe(false);
  });
});
