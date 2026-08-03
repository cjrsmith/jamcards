import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDateTime, LocalDateTime } from "@/components/LocalDateTime";

afterEach(() => vi.restoreAllMocks());

describe("LocalDateTime", () => {
  it("renders deterministic UTC markup before hydration", () => {
    const value = "2026-06-02T14:00:00.000Z";
    const markup = renderToStaticMarkup(<LocalDateTime prefix="Starts " value={value} />);

    expect(markup).toContain(`dateTime="${value}"`);
    expect(markup).toContain("Starts 2 Jun, 14:00 UTC");
  });

  it("does not force UTC when formatting for the browser", () => {
    const formatter = vi.spyOn(Date.prototype, "toLocaleString").mockReturnValue("local time");

    expect(formatDateTime("2026-06-02T14:00:00.000Z", true)).toBe("local time");
    expect(formatter).toHaveBeenCalledWith(
      undefined,
      expect.not.objectContaining({ timeZone: "UTC" }),
    );
  });
});
