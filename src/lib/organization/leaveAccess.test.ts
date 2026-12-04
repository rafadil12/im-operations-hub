import { describe, expect, it } from "vitest";
import { visibleLeaveEmployeeNos } from "./leaveAccess";
import type { OrganizationMember } from "./approvalRules";

function member(
  overrides: Partial<OrganizationMember> &
    Pick<OrganizationMember, "userId" | "employeeNo" | "positionNameEn" | "positionLevel">,
): OrganizationMember {
  return {
    nameEn: null,
    nameCn: null,
    divisionId: 1,
    employmentStatus: "Active",
    managerUserId: null,
    ...overrides,
  };
}

const members: OrganizationMember[] = [
  member({
    userId: 1,
    employeeNo: "GM",
    positionNameEn: "General Manager",
    positionLevel: 1,
    divisionId: null,
  }),
  member({
    userId: 2,
    employeeNo: "SUP",
    positionNameEn: "Supervisor",
    positionLevel: 2,
    divisionId: null,
    managerUserId: 1,
  }),
  member({
    userId: 3,
    employeeNo: "STF",
    positionNameEn: "MES Staff",
    positionLevel: 3,
    managerUserId: 2,
  }),
  member({
    userId: 4,
    employeeNo: "TEC",
    positionNameEn: "MES Technician",
    positionLevel: 4,
    managerUserId: 3,
  }),
  member({
    userId: 5,
    employeeNo: "IT",
    positionNameEn: "IT Technician",
    positionLevel: 4,
    divisionId: 2,
    managerUserId: 2,
  }),
];

describe("visibleLeaveEmployeeNos", () => {
  it("shows every employee to admin, supervisor, and general manager", () => {
    expect(
      visibleLeaveEmployeeNos(
        {
          roleName: "admin",
          employeeNo: "TEC",
          userId: 4,
          positionNameEn: "MES Technician",
          positionLevel: 4,
        },
        members,
      ),
    ).toBe("all");
    expect(
      visibleLeaveEmployeeNos(
        {
          roleName: "staff",
          employeeNo: "SUP",
          userId: 2,
          positionNameEn: "Supervisor",
          positionLevel: 2,
        },
        members,
      ),
    ).toBe("all");
    expect(
      visibleLeaveEmployeeNos(
        {
          roleName: "manager",
          employeeNo: "GM",
          userId: 1,
          positionNameEn: "General Manager",
          positionLevel: 1,
        },
        members,
      ),
    ).toBe("all");
  });

  it("shows a technician only their own leave", () => {
    expect(
      visibleLeaveEmployeeNos(
        {
          roleName: "user",
          employeeNo: "TEC",
          userId: 4,
          positionNameEn: "MES Technician",
          positionLevel: 4,
        },
        members,
      ),
    ).toEqual(["TEC"]);
  });

  it("shows a staff member their own leave and the people they approve", () => {
    const visible = visibleLeaveEmployeeNos(
      {
        roleName: "user",
        employeeNo: "STF",
        userId: 3,
        positionNameEn: "MES Staff",
        positionLevel: 3,
      },
      members,
    );
    expect(Array.isArray(visible) ? [...visible].sort() : visible).toEqual(["STF", "TEC"]);
  });
});
