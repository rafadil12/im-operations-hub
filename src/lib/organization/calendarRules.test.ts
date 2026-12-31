import { describe, expect, it } from "vitest";
import { calendarChangeError, isCalendarDate, isFutureCalendarMonth } from "./calendarRules";

const now = new Date(2026, 11, 30);
const free = { rotationOff: false, rotatesTo: null };

describe("calendar rules", () => {
  it("rejects malformed or impossible dates", () => {
    expect(isCalendarDate("2027-01-31")).toBe(true);
    expect(isCalendarDate("2027-02-30")).toBe(false);
    expect(isCalendarDate("2027-1-1")).toBe(false);
    expect(isCalendarDate(20270101)).toBe(false);
  });

  it("allows only future months", () => {
    expect(isFutureCalendarMonth("2027-01-01", now)).toBe(true);
    expect(isFutureCalendarMonth("2026-12-31", now)).toBe(false);
    expect(isFutureCalendarMonth("2026-11-01", now)).toBe(false);
    expect(calendarChangeError("2026-12-31", null, free, now)).not.toBeNull();
    expect(calendarChangeError("2027-01-05", "1", free, now)).toBeNull();
  });

  it("applies rotation locks", () => {
    const off = { rotationOff: true, rotatesTo: null };
    expect(calendarChangeError("2027-01-15", "OFF", off, now)).not.toBeNull();
    expect(calendarChangeError("2027-01-15", null, off, now)).not.toBeNull();

    const night = { rotationOff: false, rotatesTo: "N/S" as const };
    expect(calendarChangeError("2027-01-15", "OFF", night, now)).not.toBeNull();
    expect(calendarChangeError("2027-01-15", null, night, now)).toBeNull();

    const day = { rotationOff: false, rotatesTo: "D/S" as const };
    expect(calendarChangeError("2027-01-16", "1", day, now)).not.toBeNull();
    expect(calendarChangeError("2027-01-16", "OFF", day, now)).toBeNull();
  });
});
