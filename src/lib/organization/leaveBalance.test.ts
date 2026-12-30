import { describe, expect, it } from "vitest";
import {
  annualLeaveDays,
  countedAnnualLeaveDays,
  leavePeriod,
  remainingAnnualLeave,
} from "./leaveBalance";

describe("annualLeaveDays", () => {
  it("counts the morning, the afternoon, and a full day", () => {
    expect(annualLeaveDays("08:00", "12:00")).toBe(0.5);
    expect(annualLeaveDays("08:00", "11:30")).toBe(0.5);
    expect(annualLeaveDays("13:00:00", "17:00:00")).toBe(0.5);
    expect(annualLeaveDays("08:00", "17:00")).toBe(1);
    expect(annualLeaveDays("08:00", "20:00")).toBe(1);
    expect(annualLeaveDays("12:45", "20:00")).toBe(0.5);
    expect(annualLeaveDays("20:00", "00:00")).toBe(0.5);
    expect(annualLeaveDays("00:00", "08:00")).toBe(0.5);
    expect(annualLeaveDays("20:00", "08:00")).toBe(1);
  });

  it("uses shift schedule cost when provided (shift 4 full day costs 0.5)", () => {
    expect(annualLeaveDays("08:00", "17:00", "4", "2026-12-26")).toBe(0.5);
    expect(annualLeaveDays("08:00", "11:30", "4", "2026-12-26")).toBe(0.5);
    expect(annualLeaveDays("00:00", "08:00", "N", "2026-12-24")).toBe(0.5);
    expect(annualLeaveDays("20:00", "08:00", "N", "2026-12-24")).toBe(1);
  });

  it("rejects hours outside the current patterns", () => {
    expect(annualLeaveDays("09:00", "12:00")).toBeNull();
    expect(annualLeaveDays("08:00", "16:00")).toBeNull();
  });
});

describe("leavePeriod", () => {
  it("stays empty until the first anniversary", () => {
    expect(leavePeriod("2024-01-10", "2025-01-09")).toBeNull();
    expect(leavePeriod(null, "2025-01-10")).toBeNull();
  });

  it("opens a 12-day year on each anniversary", () => {
    expect(leavePeriod("2024-01-10", "2025-01-10")).toEqual({
      quota: 12,
      start: "2025-01-10",
      end: "2026-01-09",
    });
    expect(leavePeriod("2024-01-10", "2026-01-10")).toEqual({
      quota: 12,
      start: "2026-01-10",
      end: "2027-01-09",
    });
  });
});

describe("remainingAnnualLeave", () => {
  it("subtracts pending and approved days inside the current year only", () => {
    const remaining = remainingAnnualLeave("2024-01-10", "2025-06-01", [
      { requestDate: "2025-02-01", days: 1 },
      { requestDate: "2025-03-01", days: 0.5 },
      { requestDate: "2024-06-01", days: 1 },
      { requestDate: "2026-02-01", days: 1 },
    ]);
    expect(remaining).toBe(10.5);
  });

  it("counts a stored ticket with an older time range as one day", () => {
    expect(countedAnnualLeaveDays("09:00:00", "18:00:00")).toBe(1);
  });
});
