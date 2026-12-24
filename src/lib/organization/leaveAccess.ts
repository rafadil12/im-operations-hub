import type { OrganizationMember } from "./approvalRules";

export type LeaveViewer = {
  roleName: string | null;
  employeeNo: string | null;
  userId: number | null;
  positionNameEn: string | null;
  positionLevel: number | null;
  /** `null` means cross-divisions (not bound to one division). */
  divisionId: number | null;
};

function isAdminRole(roleName: string | null): boolean {
  const role = roleName?.trim().toLowerCase();
  return role === "admin" || role === "superadmin";
}

function isCrossDivisions(divisionId: number | null): boolean {
  return divisionId == null;
}

/**
 * Who may appear on the leave list for this viewer.
 *
 * - Admin / Superadmin → everyone.
 * - Level 4 → self only.
 * - Level 3 → self + lower levels (level > 3) in the same division.
 * - Level 1 / 2 → if cross-divisions (`divisionId` null) → everyone;
 *   otherwise self + lower levels in the same division.
 *
 * Approval stays separate (manager chain / `manager_id`).
 */
export function visibleLeaveEmployeeNos(
  viewer: LeaveViewer,
  members: OrganizationMember[],
): "all" | string[] {
  if (isAdminRole(viewer.roleName)) {
    return "all";
  }

  const self = viewer.employeeNo ? [viewer.employeeNo] : [];
  const level = viewer.positionLevel;

  if (level == null || !Number.isFinite(level)) {
    return self;
  }

  if ((level === 1 || level === 2) && isCrossDivisions(viewer.divisionId)) {
    return "all";
  }

  if (level >= 4) {
    return self;
  }

  // Level 3, or level 1/2 bound to a division: self + strictly lower levels in scope.
  const visible = new Set(self);
  for (const member of members) {
    if (!member.employeeNo || visible.has(member.employeeNo)) continue;
    if (member.positionLevel == null || member.positionLevel <= level) continue;

    if (!isCrossDivisions(viewer.divisionId)) {
      if (member.divisionId !== viewer.divisionId) continue;
    }

    visible.add(member.employeeNo);
  }

  return [...visible];
}
