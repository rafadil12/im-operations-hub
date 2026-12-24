import { describe, expect, it } from "vitest";
import { planStaffReportMoves, type StaffSeat } from "./staffReplacement";

function seat(overrides: Partial<StaffSeat> & Pick<StaffSeat, "userId">): StaffSeat {
  return {
    positionId: 3,
    positionNameEn: "IT Staff",
    positionLevel: 3,
    divisionId: 10,
    employmentStatus: "Active",
    managerUserId: 2,
    ...overrides,
  };
}

describe("planStaffReportMoves", () => {
  it("moves direct reports to the only remaining staff when the lead leaves", () => {
    const previous = seat({ userId: 3, positionNameEn: "IT Staff" });
    const saved = seat({
      userId: 3,
      employmentStatus: "Inactive",
      positionNameEn: "IT Staff",
    });
    const vincent = seat({ userId: 4, positionNameEn: "IT Staff", managerUserId: 2 });
    const iqbal = seat({
      userId: 5,
      positionId: 4,
      positionNameEn: "IT Technician",
      positionLevel: 4,
      managerUserId: 3,
    });
    const jonatan = seat({
      userId: 6,
      positionId: 4,
      positionNameEn: "IT Technician",
      positionLevel: 4,
      managerUserId: 3,
    });

    expect(planStaffReportMoves(saved, previous, [saved, vincent, iqbal, jonatan])).toEqual([
      { userId: 5, managerUserId: 4 },
      { userId: 6, managerUserId: 4 },
    ]);
  });

  it("leaves reports in place when no replacement staff exists", () => {
    const previous = seat({ userId: 3 });
    const saved = seat({ userId: 3, employmentStatus: "Inactive" });
    const tech = seat({
      userId: 5,
      positionId: 4,
      positionNameEn: "IT Technician",
      positionLevel: 4,
      managerUserId: 3,
    });

    expect(planStaffReportMoves(saved, previous, [saved, tech])).toEqual([]);
  });

  it("does not choose among several remaining staff", () => {
    const previous = seat({ userId: 3 });
    const saved = seat({ userId: 3, employmentStatus: "Inactive" });
    const others = [
      seat({ userId: 4, managerUserId: 2 }),
      seat({ userId: 7, managerUserId: 2 }),
    ];
    const tech = seat({
      userId: 5,
      positionId: 4,
      positionNameEn: "IT Technician",
      positionLevel: 4,
      managerUserId: 3,
    });

    expect(planStaffReportMoves(saved, previous, [saved, ...others, tech])).toEqual([]);
  });

  it("pulls orphaned technicians to the staff member who was just saved", () => {
    const jose = seat({
      userId: 8,
      positionId: 11,
      positionNameEn: "Intelligent Logistics Staff",
      divisionId: 30,
      managerUserId: 2,
    });
    const aulia = seat({
      userId: 9,
      positionId: 12,
      positionNameEn: "Intelligent Logistics Technician",
      positionLevel: 4,
      divisionId: 30,
      managerUserId: 3,
    });
    const departed = seat({
      userId: 3,
      positionId: 11,
      positionNameEn: "Intelligent Logistics Staff",
      divisionId: 30,
      employmentStatus: "Inactive",
    });

    expect(planStaffReportMoves(jose, null, [jose, aulia, departed])).toEqual([
      { userId: 9, managerUserId: 8 },
    ]);
  });
});
