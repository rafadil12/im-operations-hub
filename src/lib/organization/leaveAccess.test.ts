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
    userId: 6,
    employeeNo: "SUP-MES",
    positionNameEn: "Supervisor",
    positionLevel: 2,
    divisionId: 1,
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
  member({
    userId: 7,
    employeeNo: "IT-STF",
    positionNameEn: "IT Staff",
    positionLevel: 3,
    divisionId: 2,
    managerUserId: 2,
  }),
];

describe("visibleLeaveEmployeeNos", () => {
  it("shows every employee to leave managers regardless of position", () => {
    expect(
      visibleLeaveEmployeeNos(
        {
          canManageAll: true,
          employeeNo: "TEC",
          userId: 4,
          positionNameEn: "MES Technician",
          positionLevel: 4,
          divisionId: 1,
        },
        members,
      ),
    ).toBe("all");
    expect(
      visibleLeaveEmployeeNos(
        {
          canManageAll: true,
          employeeNo: "TEC",
          userId: 4,
          positionNameEn: "MES Technician",
          positionLevel: 4,
          divisionId: 1,
        },
        members,
      ),
    ).toBe("all");
  });

  it("shows every employee to level 1 and 2 when cross-divisions", () => {
    expect(
      visibleLeaveEmployeeNos(
        {
          canManageAll: false,
          employeeNo: "GM",
          userId: 1,
          positionNameEn: "General Manager",
          positionLevel: 1,
          divisionId: null,
        },
        members,
      ),
    ).toBe("all");
    expect(
      visibleLeaveEmployeeNos(
        {
          canManageAll: false,
          employeeNo: "SUP",
          userId: 2,
          positionNameEn: "Supervisor",
          positionLevel: 2,
          divisionId: null,
        },
        members,
      ),
    ).toBe("all");
  });

  it("limits a division-bound supervisor to lower levels in that division", () => {
    const visible = visibleLeaveEmployeeNos(
      {
        canManageAll: false,
        employeeNo: "SUP-MES",
        userId: 6,
        positionNameEn: "Supervisor",
        positionLevel: 2,
        divisionId: 1,
      },
      members,
    );
    expect(Array.isArray(visible) ? [...visible].sort() : visible).toEqual([
      "STF",
      "SUP-MES",
      "TEC",
    ]);
  });

  it("shows a technician only their own leave", () => {
    expect(
      visibleLeaveEmployeeNos(
        {
          canManageAll: false,
          employeeNo: "TEC",
          userId: 4,
          positionNameEn: "MES Technician",
          positionLevel: 4,
          divisionId: 1,
        },
        members,
      ),
    ).toEqual(["TEC"]);
  });

  it("shows a staff member their own leave and level 4 in the same division", () => {
    const visible = visibleLeaveEmployeeNos(
      {
        canManageAll: false,
        employeeNo: "STF",
        userId: 3,
        positionNameEn: "MES Staff",
        positionLevel: 3,
        divisionId: 1,
      },
      members,
    );
    expect(Array.isArray(visible) ? [...visible].sort() : visible).toEqual(["STF", "TEC"]);
  });

  it("includes employees whose assigned approver is the viewer", () => {
    const crossReport = member({
      userId: 8,
      employeeNo: "CROSS",
      positionNameEn: "IT Technician",
      positionLevel: 4,
      divisionId: 2,
      managerUserId: 3,
    });
    const visible = visibleLeaveEmployeeNos(
      {
        canManageAll: false,
        employeeNo: "STF",
        userId: 3,
        positionNameEn: "MES Staff",
        positionLevel: 3,
        divisionId: 1,
      },
      [...members, crossReport],
    );
    expect(visible).toContain("CROSS");
  });

  it("does not let staff see other divisions", () => {
    const visible = visibleLeaveEmployeeNos(
      {
        canManageAll: false,
        employeeNo: "IT-STF",
        userId: 7,
        positionNameEn: "IT Staff",
        positionLevel: 3,
        divisionId: 2,
      },
      members,
    );
    expect(Array.isArray(visible) ? [...visible].sort() : visible).toEqual(["IT", "IT-STF"]);
  });
});
