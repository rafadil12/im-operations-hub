import {
  isSupervisorPosition,
  resolveLeaveApproverUserId,
  type OrganizationMember,
} from "./approvalRules";

export type LeaveViewer = {
  roleName: string | null;
  employeeNo: string | null;
  userId: number | null;
  positionNameEn: string | null;
  positionLevel: number | null;
};

function isAdminRole(roleName: string | null): boolean {
  const role = roleName?.trim().toLowerCase();
  return role === "admin" || role === "superadmin";
}

function isGeneralManager(viewer: LeaveViewer): boolean {
  return (
    viewer.positionNameEn?.trim().toLowerCase() === "general manager" ||
    viewer.positionLevel === 1
  );
}

function isTechnicianPosition(name: string | null): boolean {
  return name?.trim().toLowerCase().endsWith("technician") ?? false;
}

function isStaffPosition(name: string | null): boolean {
  return name?.trim().toLowerCase().endsWith("staff") ?? false;
}

/**
 * `all` means every employee. Otherwise the list is the employee numbers
 * whose leave this account may see.
 */
export function visibleLeaveEmployeeNos(
  viewer: LeaveViewer,
  members: OrganizationMember[],
): "all" | string[] {
  if (isAdminRole(viewer.roleName) || isSupervisorPosition(viewer.positionNameEn) || isGeneralManager(viewer)) {
    return "all";
  }

  const self = viewer.employeeNo ? [viewer.employeeNo] : [];
  if (isTechnicianPosition(viewer.positionNameEn) || !isStaffPosition(viewer.positionNameEn)) {
    return self;
  }

  if (viewer.userId == null) return self;

  const memberNos = members
    .filter((member) => resolveLeaveApproverUserId(member, members) === viewer.userId)
    .map((member) => member.employeeNo);

  return [...new Set([...self, ...memberNos])];
}
