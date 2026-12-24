import { describe, expect, it } from "vitest";
import {
  isEligibleReportsToCandidate,
  positionHasReportsTo,
  resolveReportsToAfterPositionChange,
} from "./reportsToOptions";

const gm = { userId: 1, positionNameEn: "General Manager", divisionId: null };
const supervisor = { userId: 2, positionNameEn: "Supervisor", divisionId: null };
const mesStaff = { userId: 3, positionNameEn: "MES Staff", divisionId: 10 };
const ilStaff = { userId: 4, positionNameEn: "Intelligent Logistics Staff", divisionId: 20 };
const mesTech = { userId: 5, positionNameEn: "MES Technician", divisionId: 10 };

describe("reportsToOptions", () => {
  it("hides Reports To for General Manager", () => {
    expect(positionHasReportsTo("General Manager")).toBe(false);
    expect(positionHasReportsTo("MES Staff")).toBe(true);
  });

  it("limits Supervisor to General Manager", () => {
    expect(isEligibleReportsToCandidate(gm, "Supervisor", null)).toBe(true);
    expect(isEligibleReportsToCandidate(mesStaff, "Supervisor", null)).toBe(false);
  });

  it("limits Staff to Supervisor", () => {
    expect(isEligibleReportsToCandidate(supervisor, "MES Staff", 10)).toBe(true);
    expect(isEligibleReportsToCandidate(gm, "MES Staff", 10)).toBe(false);
    expect(isEligibleReportsToCandidate(mesTech, "MES Staff", 10)).toBe(false);
  });

  it("limits Technician to same-division Staff", () => {
    expect(isEligibleReportsToCandidate(mesStaff, "MES Technician", 10)).toBe(true);
    expect(isEligibleReportsToCandidate(ilStaff, "MES Technician", 10)).toBe(false);
    expect(isEligibleReportsToCandidate(supervisor, "MES Technician", 10)).toBe(false);
  });

  it("clears manager for GM and prefills GM for Supervisor", () => {
    const candidates = [gm, supervisor, mesStaff];
    expect(
      resolveReportsToAfterPositionChange({
        positionNameEn: "General Manager",
        currentManagerId: 2,
        employeeUserId: 1,
        employeeDivisionId: null,
        candidates,
      }),
    ).toBeNull();
    expect(
      resolveReportsToAfterPositionChange({
        positionNameEn: "Supervisor",
        currentManagerId: null,
        employeeUserId: 2,
        employeeDivisionId: null,
        candidates,
      }),
    ).toBe(1);
  });
});
