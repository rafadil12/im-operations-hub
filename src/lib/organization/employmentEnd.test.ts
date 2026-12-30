import { describe, expect, it } from "vitest";
import {
  isDateOnly,
  isStatusReason,
  isWithinAttendanceRange,
  toDateOnly,
} from "./employmentEnd";

describe("employmentEnd", () => {
  it("accepts only the fixed reasons", () => {
    expect(isStatusReason("RESIGNED")).toBe(true);
    expect(isStatusReason("EOC")).toBe(true);
    expect(isStatusReason("EXCLUDED_SCHEDULE")).toBe(true);
    expect(isStatusReason("resigned")).toBe(false);
    expect(isStatusReason("")).toBe(false);
  });

  it("validates calendar dates", () => {
    expect(isDateOnly("2026-11-30")).toBe(true);
    expect(isDateOnly("2026-02-30")).toBe(false);
    expect(isDateOnly("2026-1-3")).toBe(false);
  });

  it("normalizes DB values to YYYY-MM-DD", () => {
    expect(toDateOnly("2026-12-23T00:00:00.000Z")).toBe("2026-12-23");
    expect(toDateOnly(new Date(2026, 11, 5))).toBe("2026-12-05");
    expect(toDateOnly(null)).toBeNull();
  });

  it("checks the join..end range (inclusive)", () => {
    expect(isWithinAttendanceRange("2026-12-10", "2026-12-10", "2026-12-20")).toBe(true);
    expect(isWithinAttendanceRange("2026-12-09", "2026-12-10", null)).toBe(false);
    expect(isWithinAttendanceRange("2026-12-21", null, "2026-12-20")).toBe(false);
    expect(isWithinAttendanceRange("2026-12-21", null, null)).toBe(true);
  });
});
