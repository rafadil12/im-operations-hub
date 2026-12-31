import { resolveLeaveApproverUserId, type OrganizationMember } from "./approvalRules";

export type LeaveViewer = {
  /** Holds `organization.leave.manage`. */
  canManageAll: boolean;
  employeeNo: string | null;
  userId: number | null;
  positionNameEn: string | null;
  positionLevel: number | null;
  /** `null` means cross-divisions (not bound to one division). */
  divisionId: number | null;
};

function isCrossDivisions(divisionId: number | null): boolean {
  return divisionId == null;
}

/**
 * Who may appear on the leave list for this viewer.
 *
 * - Leave managers (`organization.leave.manage`) → everyone.
 * - Level 4 → self only.
 * - Level 3 → self + lower levels (level > 3) in the same division.
 * - Level 1 / 2 → if cross-divisions (`divisionId` null) → everyone;
 *   otherwise self + lower levels in the same division.
 *
 * Anyone whose approver is this viewer is always included, so an approver
 * can reach every request assigned to them.
 */
export function visibleLeaveEmployeeNos(
  viewer: LeaveViewer,
  members: OrganizationMember[],
): "all" | string[] {
  if (viewer.canManageAll) {
    return "all";
  }

  const level = viewer.positionLevel;
  const hasLevel = level != null && Number.isFinite(level);

  if (hasLevel && (level === 1 || level === 2) && isCrossDivisions(viewer.divisionId)) {
    return "all";
  }

  const visible = new Set(viewer.employeeNo ? [viewer.employeeNo] : []);
  if (viewer.userId != null) {
    for (const member of members) {
      if (member.employeeNo && resolveLeaveApproverUserId(member, members) === viewer.userId) {
        visible.add(member.employeeNo);
      }
    }
  }

  if (!hasLevel || level >= 4) {
    return [...visible];
  }

  // Level 3, or level 1/2 bound to a division: self + strictly lower levels in scope.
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
