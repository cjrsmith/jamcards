import { describe, expect, it } from "vitest";
import {
  advanceCompletionDateDefault, completionDateInputMinimum, isCompletionOnOrAfterUtcMinimum,
  localCalendarDate, parseCalendarDate, resolveSubmissionToday,
} from "./calendarDate";

describe("calendar dates", () => {
  it("formats local date getters with padding, including local tomorrow from UTC", () => {
    const localTomorrow = { getFullYear: () => 2026, getMonth: () => 7, getDate: () => 3 };
    expect(localCalendarDate(localTomorrow)).toBe("2026-08-03");
    expect(localCalendarDate({ getFullYear: () => 2026, getMonth: () => 0, getDate: () => 4 })).toBe("2026-01-04");
  });

  it("strictly parses real YYYY-MM-DD dates", () => {
    expect(parseCalendarDate("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseCalendarDate("2026-02-30")).toBeNull();
    expect(parseCalendarDate("2026-2-03")).toBeNull();
    expect(parseCalendarDate("2026-13-01")).toBeNull();
    expect(parseCalendarDate("0000-01-01")).toBeNull();
  });

  it("allows one day of UTC lower-bound tolerance, but not two", () => {
    expect(isCompletionOnOrAfterUtcMinimum("2026-08-01", "2026-08-02")).toBe(true);
    expect(isCompletionOnOrAfterUtcMinimum("2026-07-31", "2026-08-02")).toBe(false);
    expect(isCompletionOnOrAfterUtcMinimum("2026-02-30", "2026-08-02")).toBe(false);
  });

  it("advances untouched defaults without replacing user-selected dates", () => {
    expect(advanceCompletionDateDefault("", "", "2026-08-02")).toBe("2026-08-02");
    expect(advanceCompletionDateDefault("2026-08-02", "2026-08-02", "2026-08-03")).toBe("2026-08-03");
    expect(advanceCompletionDateDefault("2026-08-01", "2026-08-02", "2026-08-03")).toBe("2026-08-01");
    expect(advanceCompletionDateDefault("2026-08-02", "2026-08-02", "invalid")).toBe("2026-08-02");
  });

  it("always exposes the one-day lower tolerance across calendar boundaries", () => {
    expect(completionDateInputMinimum("2026-08-02")).toBe("2026-08-01");
    expect(completionDateInputMinimum("2026-03-01")).toBe("2026-02-28");
    expect(completionDateInputMinimum("2024-03-01")).toBe("2024-02-29");
    expect(completionDateInputMinimum("2026-01-01")).toBe("2025-12-31");
  });

  it("omits invalid and underflowing lower bounds safely", () => {
    expect(completionDateInputMinimum("invalid")).toBeUndefined();
    expect(completionDateInputMinimum("0001-01-01")).toBeUndefined();
  });

  it("accepts client dates within one day of the server UTC date", () => {
    const now = new Date("2026-08-02T23:30:00.000Z");
    expect(resolveSubmissionToday("2026-08-01", now)).toBe("2026-08-01");
    expect(resolveSubmissionToday("2026-08-02", now)).toBe("2026-08-02");
    expect(resolveSubmissionToday("2026-08-03", now)).toBe("2026-08-03");
  });

  it("rejects malformed and two-day-offset client dates", () => {
    const now = new Date("2026-08-02T12:00:00.000Z");
    expect(resolveSubmissionToday("2026-07-31", now)).toBeNull();
    expect(resolveSubmissionToday("2026-08-04", now)).toBeNull();
    expect(resolveSubmissionToday("2026-02-30", now)).toBeNull();
  });
});
