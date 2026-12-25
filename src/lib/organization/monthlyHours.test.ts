import { describe, expect, it } from "vitest";
import {
  calculateMonthlyTotalHours,
  monthlyWorkHours,
} from "./monthlyHours";

describe("calculateMonthlyTotalHours (Opsi A)", () => {
  it("keeps total equal to work hours at or below 173", () => {
    expect(calculateMonthlyTotalHours({ normalWorkHours: 150, holidayWorkHours: 0 })).toBe(150);
    expect(calculateMonthlyTotalHours({ normalWorkHours: 150, holidayWorkHours: 23 })).toBe(173);
  });

  it("applies x1.5 to non-holiday hours above 173", () => {
    // 180 normal → 173 + 7 x 1.5
    expect(calculateMonthlyTotalHours({ normalWorkHours: 180, holidayWorkHours: 0 })).toBeCloseTo(183.5);
  });

  it("matches the agreed example: 194 normal + 16 holiday = 236.5", () => {
    expect(calculateMonthlyTotalHours({ normalWorkHours: 194, holidayWorkHours: 16 })).toBeCloseTo(236.5);
  });

  it("does not double-count holiday hours", () => {
    // 150 normal + 40 holiday = 190 > 173 → 150 + 0 + 40 x 2 = 230
    expect(calculateMonthlyTotalHours({ normalWorkHours: 150, holidayWorkHours: 40 })).toBe(230);
  });

  it("treats negative or invalid input as zero", () => {
    expect(calculateMonthlyTotalHours({ normalWorkHours: -5, holidayWorkHours: Number.NaN })).toBe(0);
    expect(monthlyWorkHours({ normalWorkHours: 10, holidayWorkHours: 6 })).toBe(16);
  });
});
