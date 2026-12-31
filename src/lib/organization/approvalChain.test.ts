import { describe, expect, it } from "vitest";
import {
  canDecideLeave,
  isSupervisorPosition,
  resolveAssignedManagerId,
  resolveLeaveApproverUserId,
  resolveManagerUserId,
  suggestManagerUserId,
  wouldCreateManagerCycle,
  type OrganizationMember,
} from "./approvalRules";

function member(
  overrides: Partial<OrganizationMember> &
    Pick<OrganizationMember, "userId" | "positionNameEn" | "positionLevel">,
): OrganizationMember {
  return {
    employeeNo: String(overrides.userId),
    nameEn: null,
    nameCn: null,
    divisionId: overrides.divisionId ?? 1,
    employmentStatus: "Active",
    managerUserId: null,
    ...overrides,
  };
}

const directory: OrganizationMember[] = [
  member({
    userId: 1,
    positionNameEn: "General Manager",
    positionLevel: 1,
    divisionId: null,
  }),
  member({
    userId: 2,
    positionNameEn: "Supervisor",
    positionLevel: 2,
    divisionId: null,
    nameEn: "Antoni Lau",
    managerUserId: 1,
  }),
  member({
    userId: 3,
    positionNameEn: "IT Staff",
    positionLevel: 3,
    divisionId: 10,
    managerUserId: 2,
  }),
  member({
    userId: 4,
    positionNameEn: "IT Technician",
    positionLevel: 4,
    divisionId: 10,
    managerUserId: 3,
  }),
  member({
    userId: 5,
    positionNameEn: "MES Staff",
    positionLevel: 3,
    divisionId: 20,
    managerUserId: 2,
  }),
  member({
    userId: 6,
    positionNameEn: "MES Technician",
    positionLevel: 4,
    divisionId: 20,
    managerUserId: 5,
  }),
];

describe("resolveManagerUserId", () => {
  it("uses the stored manager when present", () => {
    expect(resolveManagerUserId(directory[3], directory)).toBe(3);
    expect(resolveManagerUserId(directory[2], directory)).toBe(2);
    expect(isSupervisorPosition("Supervisor")).toBe(true);
  });

  it("suggests Supervisor for staff and Staff for technician by level", () => {
    const withoutStored = directory.map((row) => ({ ...row, managerUserId: null }));
    expect(suggestManagerUserId(withoutStored[2], withoutStored)).toBe(2);
    expect(suggestManagerUserId(withoutStored[3], withoutStored)).toBe(3);
    expect(suggestManagerUserId(withoutStored[5], withoutStored)).toBe(5);
    expect(suggestManagerUserId(withoutStored[1], withoutStored)).toBe(1);
    expect(suggestManagerUserId(withoutStored[0], withoutStored)).toBeNull();
  });

  it("auto-assigns GM when Supervisor Reports To is cleared", () => {
    const supervisor = { ...directory[1], managerUserId: null };
    expect(resolveAssignedManagerId(supervisor, directory, null)).toBe(1);
    expect(resolveAssignedManagerId(supervisor, directory, undefined)).toBe(1);
    expect(resolveAssignedManagerId(directory[0], directory, null)).toBeNull();
  });

  it("does not suggest staff from another division for a technician", () => {
    const technician = member({
      userId: 7,
      positionNameEn: "IT Technician",
      positionLevel: 4,
      divisionId: 10,
      managerUserId: null,
    });
    const otherDivision = directory
      .filter((person) => person.userId !== 3)
      .map((row) => ({ ...row, managerUserId: null }));
    expect(suggestManagerUserId(technician, otherDivision)).toBeNull();
  });

  it("prefers the active Supervisor when more than one exists", () => {
    const inactive = member({
      userId: 8,
      positionNameEn: "Supervisor",
      positionLevel: 2,
      employmentStatus: "Inactive",
      managerUserId: null,
    });
    const staff = member({
      userId: 9,
      positionNameEn: "IT Staff",
      positionLevel: 3,
      divisionId: 10,
      managerUserId: null,
    });
    const peers = [inactive, { ...directory[1], managerUserId: null }, staff];
    expect(suggestManagerUserId(staff, peers)).toBe(2);
  });

  it("lets a Supervisor self-approve even when the department manager is their org manager", () => {
    expect(resolveLeaveApproverUserId(directory[1], directory)).toBeNull();
    expect(resolveManagerUserId(directory[1], directory)).toBe(1);
  });

  it("sends staff leave to the Supervisor and technician leave to staff", () => {
    expect(resolveLeaveApproverUserId(directory[2], directory)).toBe(2);
    expect(resolveLeaveApproverUserId(directory[3], directory)).toBe(3);
  });

  it("does not send staff leave to the department manager", () => {
    const staff = { ...directory[2], managerUserId: 1 };
    expect(resolveLeaveApproverUserId(staff, directory)).toBe(2);
  });

  it("allows self-approval only for Supervisor and General Manager", () => {
    expect(canDecideLeave(directory[0], 1, directory)).toBe(true);
    expect(canDecideLeave(directory[1], 2, directory)).toBe(true);
    expect(canDecideLeave(directory[1], 1, directory)).toBe(false);
    expect(canDecideLeave(directory[3], 3, directory)).toBe(true);
    expect(canDecideLeave(directory[3], 2, directory)).toBe(false);
    expect(canDecideLeave(directory[3], 4, directory)).toBe(false);

    const orphan = member({ userId: 9, positionNameEn: null, positionLevel: null });
    expect(canDecideLeave(orphan, 9, [...directory, orphan])).toBe(false);
  });

  it("detects manager cycles", () => {
    expect(wouldCreateManagerCycle(3, 4, directory)).toBe(true);
    expect(wouldCreateManagerCycle(4, 2, directory)).toBe(false);
    expect(wouldCreateManagerCycle(2, 2, directory)).toBe(true);
  });
});
