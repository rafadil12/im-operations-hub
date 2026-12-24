import { describe, expect, it } from "vitest";
import {
  annualLeaveCostFor,
  leaveEffect,
  plannedHoursForDay,
  shiftSpec,
} from "./shiftHours";

const WEEKDAY = "2026-12-22"; // Tuesday
const SATURDAY = "2026-12-26";

describe("shiftSpec", () => {
  it("has the confirmed paid hours", () => {
    expect(shiftSpec("D")?.paidHours).toBe(10.5);
    expect(shiftSpec("N")?.paidHours).toBe(10.5);
    expect(shiftSpec("1")?.paidHours).toBe(8);
    expect(shiftSpec("4", WEEKDAY)?.paidHours).toBe(4);
  });

  it("makes shift 4 on Saturday 3.5h", () => {
    expect(shiftSpec("4", SATURDAY)?.paidHours).toBe(3.5);
  });

  it("returns null for OFF and unknown codes", () => {
    expect(shiftSpec("OFF")).toBeNull();
    expect(shiftSpec(null)).toBeNull();
  });
});

describe("annual leave on a day shift", () => {
  it("full day counts 8 hours and costs 1", () => {
    expect(leaveEffect("D", WEEKDAY, { type: "AL" })).toEqual({
      readHours: 8,
      takenHours: 10.5,
      annualLeaveCost: 1,
    });
  });

  it("morning half leaves 6.5 hours and costs 0.5", () => {
    const effect = leaveEffect("D", WEEKDAY, { type: "AL", startTime: "08:00", endTime: "12:00" });
    expect(effect.readHours).toBe(6.5);
    expect(effect.annualLeaveCost).toBe(0.5);
  });

  it("afternoon half from 12:00 leaves 4 hours and costs 0.5", () => {
    const effect = leaveEffect("D", WEEKDAY, { type: "AL", startTime: "12:00", endTime: "20:00" });
    expect(effect.readHours).toBe(4);
    expect(effect.annualLeaveCost).toBe(0.5);
  });

  it("AL that covers the full day by times costs 1 and reads 8", () => {
    const effect = leaveEffect("D", WEEKDAY, { type: "AL", startTime: "08:00", endTime: "20:00" });
    expect(effect.readHours).toBe(8);
    expect(effect.annualLeaveCost).toBe(1);
  });
});

describe("annual leave on night shift", () => {
  it("20:00-00:00 leaves 6.5 hours of the shift", () => {
    const effect = leaveEffect("N", WEEKDAY, { type: "AL", startTime: "20:00", endTime: "00:00" });
    expect(effect.readHours).toBe(6.5);
    expect(effect.annualLeaveCost).toBe(0.5);
  });

  it("00:00-08:00 leaves 4 hours of the shift", () => {
    const effect = leaveEffect("N", WEEKDAY, { type: "AL", startTime: "00:00", endTime: "08:00" });
    expect(effect.readHours).toBe(4);
    expect(effect.annualLeaveCost).toBe(0.5);
  });
});

describe("annual leave and MC on shift 1 and shift 4", () => {
  it("shift 1 full day AL costs 1 and reads 8", () => {
    expect(leaveEffect("1", WEEKDAY, { type: "AL" })).toEqual({
      readHours: 8,
      takenHours: 8,
      annualLeaveCost: 1,
    });
  });

  it("shift 4 full day AL costs 0.5 and reads 4", () => {
    expect(leaveEffect("4", WEEKDAY, { type: "AL" })).toEqual({
      readHours: 4,
      takenHours: 4,
      annualLeaveCost: 0.5,
    });
  });

  it("MC reads the full day but costs no annual leave", () => {
    expect(leaveEffect("D", WEEKDAY, { type: "MC" })).toEqual({
      readHours: 8,
      takenHours: 10.5,
      annualLeaveCost: 0,
    });
    expect(annualLeaveCostFor("D", WEEKDAY, null, null)).toBe(1);
  });

  it("ALPA reads 0 and costs nothing", () => {
    expect(leaveEffect("D", WEEKDAY, { type: "ALPA" }).readHours).toBe(0);
    expect(leaveEffect("D", WEEKDAY, { type: "ALPA" }).annualLeaveCost).toBe(0);
  });
});

describe("UPL", () => {
  it("removes only hours inside the work segments", () => {
    const effect = leaveEffect("D", WEEKDAY, { type: "UPL", startTime: "10:00", endTime: "11:00" });
    expect(effect.takenHours).toBe(1);
    expect(effect.readHours).toBe(9.5);
  });

  it("does not subtract the lunch break", () => {
    const effect = leaveEffect("1", WEEKDAY, { type: "UPL", startTime: "11:30", endTime: "13:30" });
    expect(effect.takenHours).toBe(1);
    expect(effect.readHours).toBe(7);
  });

  it("time after the shift does not add hours", () => {
    const effect = leaveEffect("1", WEEKDAY, { type: "UPL", startTime: "17:00", endTime: "19:00" });
    expect(effect.takenHours).toBe(0);
    expect(effect.readHours).toBe(8);
  });
});

describe("plannedHoursForDay", () => {
  it("returns the shift paid hours with no leave", () => {
    expect(plannedHoursForDay("D", WEEKDAY, [])).toBe(10.5);
  });

  it("subtracts UPL from the shift", () => {
    expect(
      plannedHoursForDay("N", WEEKDAY, [{ type: "UPL", startTime: "22:00", endTime: "23:00" }]),
    ).toBe(9.5);
  });

  it("uses the Saturday value for shift 4", () => {
    expect(plannedHoursForDay("4", SATURDAY, [])).toBe(3.5);
  });
});
