import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "./access";
import {
  PERMISSION_REQUIRES,
  togglePermissionCodes,
  withRequiredPermissions,
} from "./permissionDependencies";

const sorted = (codes: string[]) => [...codes].sort();

describe("permission dependencies", () => {
  it("selects the whole requirement chain", () => {
    expect(
      sorted(togglePermissionCodes([], [PERMISSIONS.organizationShiftGenerateCurrent], true))
    ).toEqual(
      sorted([
        PERMISSIONS.organizationShiftGenerateCurrent,
        PERMISSIONS.organizationShiftGenerate,
        PERMISSIONS.organizationShiftRead,
      ])
    );
    expect(sorted(withRequiredPermissions([PERMISSIONS.organizationLeaveManage]))).toEqual(
      sorted([
        PERMISSIONS.organizationLeaveManage,
        PERMISSIONS.organizationLeaveSubmit,
        PERMISSIONS.organizationLeaveRead,
      ])
    );
  });

  it("deselects dependents and keeps other groups", () => {
    const selected = withRequiredPermissions([
      PERMISSIONS.organizationShiftGenerateCurrent,
      PERMISSIONS.organizationShiftExport,
      PERMISSIONS.organizationAttendanceSync,
    ]);
    expect(sorted(togglePermissionCodes(selected, [PERMISSIONS.organizationShiftRead], false))).toEqual(
      sorted([PERMISSIONS.organizationAttendanceSync, PERMISSIONS.organizationAttendanceRead])
    );
    expect(
      sorted(togglePermissionCodes(selected, [PERMISSIONS.organizationShiftGenerate], false))
    ).toEqual(
      sorted([
        PERMISSIONS.organizationShiftExport,
        PERMISSIONS.organizationShiftRead,
        PERMISSIONS.organizationAttendanceSync,
        PERMISSIONS.organizationAttendanceRead,
      ])
    );
  });

  it("keeps the requirement when only the dependent is deselected", () => {
    expect(
      togglePermissionCodes(
        [PERMISSIONS.organizationLeaveRead, PERMISSIONS.organizationLeaveSubmit],
        [PERMISSIONS.organizationLeaveSubmit],
        false
      )
    ).toEqual([PERMISSIONS.organizationLeaveRead]);
  });

  it("leaves permissions outside Organization independent", () => {
    expect(togglePermissionCodes([], [PERMISSIONS.safetySubmissionCreate], true)).toEqual([
      PERMISSIONS.safetySubmissionCreate,
    ]);
  });

  it("covers every non-view Organization permission", () => {
    const roots: string[] = [
      PERMISSIONS.organizationOverviewView,
      PERMISSIONS.organizationShiftRead,
      PERMISSIONS.organizationAttendanceRead,
      PERMISSIONS.organizationLeaveRead,
      PERMISSIONS.organizationPositionManage,
    ];
    for (const code of Object.values(PERMISSIONS)) {
      if (!code.startsWith("organization.") || roots.includes(code)) continue;
      expect(PERMISSION_REQUIRES[code], code).toBeDefined();
    }
  });
});
