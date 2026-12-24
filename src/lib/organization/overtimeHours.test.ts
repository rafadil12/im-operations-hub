import { describe, expect, it } from "vitest";
import { offDayRegularHours, overtimeHours, overtimeRequestHours } from "./overtimeHours";

describe("overtimeHours on shift 1", () => {
  it("counts full hours from 17:45", () => {
    expect(overtimeHours("1", "17:45", "18:44")).toBe(0);
    expect(overtimeHours("1", "17:45", "18:45")).toBe(1);
    expect(overtimeHours("1", "17:45", "19:44")).toBe(1);
    expect(overtimeHours("1", "17:45", "19:45")).toBe(2);
    expect(overtimeHours("1", "17:45", "19:59")).toBe(2);
  });

  it("counts 2.5h when staying until 20:00, plus full hours after", () => {
    expect(overtimeHours("1", "17:45", "20:00")).toBe(2.5);
    expect(overtimeHours("1", "17:45", "20:59")).toBe(2.5);
    expect(overtimeHours("1", "17:45", "21:00")).toBe(3.5);
  });

  it("ignores time before 17:45", () => {
    expect(overtimeHours("1", "17:00", "19:00")).toBe(1);
    expect(overtimeHours("1", "17:00", "20:00")).toBe(2.5);
  });
});

describe("overtimeHours on other shifts", () => {
  it("D starts at 20:00", () => {
    expect(overtimeHours("D", "20:00", "21:59")).toBe(1);
    expect(overtimeHours("D", "20:00", "22:00")).toBe(2);
  });

  it("N starts at 08:00", () => {
    expect(overtimeHours("N", "08:00", "10:00")).toBe(2);
    expect(overtimeHours("N", "20:00", "10:30")).toBe(2);
  });

  it("4 starts at 13:00, Saturday included", () => {
    expect(overtimeHours("4", "12:30", "14:00")).toBe(1);
    expect(overtimeHours("4", "13:00", "17:00")).toBe(4);
  });
});

describe("OFF day overtime", () => {
  it("credits regular hours plus the shift 1 overtime rule", () => {
    expect(offDayRegularHours("08:00", "17:00")).toBe(8);
    expect(overtimeRequestHours("OFF", "08:00", "20:00")).toEqual({ offDayRegular: 8, overtime: 2.5 });
    expect(overtimeRequestHours("OFF", "08:00", "12:00")).toEqual({ offDayRegular: 4, overtime: 0 });
  });
});
