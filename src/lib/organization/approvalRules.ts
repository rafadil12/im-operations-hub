export type OrganizationMember = {
  userId: number;
  employeeNo: string;
  nameEn: string | null;
  nameCn: string | null;
  positionNameEn: string | null;
  positionId?: number | null;
  positionLevel: number | null;
  divisionId: number | null;
  employmentStatus: string | null;
  /** Stored direct manager (`employee_organization.manager_id`). */
  managerUserId?: number | null;
};

export function isSupervisorPosition(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "supervisor";
}

function preferActive(members: OrganizationMember[]): OrganizationMember | null {
  if (!members.length) return null;
  return [...members].sort((left, right) => {
    const rank = (status: string | null) => (status === "Active" ? 0 : 1);
    const byStatus = rank(left.employmentStatus) - rank(right.employmentStatus);
    if (byStatus !== 0) return byStatus;
    return left.userId - right.userId;
  })[0];
}

/**
 * Suggest a manager from position level:
 * nearest higher level (smaller number), same division or cross-division.
 * Falls back to any higher level when no same-division match exists.
 */
export function suggestManagerUserId(
  member: OrganizationMember,
  members: OrganizationMember[],
): number | null {
  const level = member.positionLevel;
  if (level == null || !Number.isFinite(level)) return null;

  const higher = members.filter(
    (candidate) =>
      candidate.userId !== member.userId &&
      candidate.positionLevel != null &&
      candidate.positionLevel < level,
  );
  if (!higher.length) return null;

  const nearestLevel = Math.max(...higher.map((candidate) => candidate.positionLevel as number));
  const nearest = higher.filter((candidate) => candidate.positionLevel === nearestLevel);

  const scoped =
    member.divisionId == null
      ? nearest
      : nearest.filter(
          (candidate) =>
            candidate.divisionId == null || candidate.divisionId === member.divisionId,
        );

  return preferActive(scoped)?.userId ?? null;
}

function isDepartmentManager(member: OrganizationMember): boolean {
  return member.positionNameEn?.trim().toLowerCase() === "general manager" || member.positionLevel === 1;
}

/**
 * Leave approval stops at Supervisor.
 * Technician -> stored manager when that person is not the department manager,
 * otherwise the nearest higher level in the same division (Staff).
 * Staff -> Supervisor.
 * Supervisor and General Manager approve their own requests.
 */
export function resolveLeaveApproverUserId(
  member: OrganizationMember,
  members: OrganizationMember[],
): number | null {
  if (isSupervisorPosition(member.positionNameEn) || isDepartmentManager(member)) {
    return null;
  }

  const stored =
    member.managerUserId == null
      ? null
      : (members.find((candidate) => candidate.userId === member.managerUserId) ?? null);

  if (stored && !isDepartmentManager(stored) && stored.userId !== member.userId) {
    return stored.userId;
  }

  const suggestedId = suggestManagerUserId(
    { ...member, managerUserId: null },
    members,
  );
  if (suggestedId == null) return null;
  const suggested = members.find((candidate) => candidate.userId === suggestedId) ?? null;
  if (!suggested || isDepartmentManager(suggested)) return null;
  return suggested.userId;
}

/**
 * Whether `approverUserId` may approve or reject `requester`'s leave.
 * Only Supervisor and General Manager may decide their own requests.
 */
export function canDecideLeave(
  requester: OrganizationMember,
  approverUserId: number,
  members: OrganizationMember[],
): boolean {
  if (requester.userId === approverUserId) {
    return isSupervisorPosition(requester.positionNameEn) || isDepartmentManager(requester);
  }
  return resolveLeaveApproverUserId(requester, members) === approverUserId;
}

/**
 * Org-chart manager: stored manager when present, otherwise a level suggestion.
 */
export function resolveManagerUserId(
  member: OrganizationMember,
  members: OrganizationMember[],
): number | null {
  if (member.managerUserId != null) {
    const stored = members.find((candidate) => candidate.userId === member.managerUserId);
    if (stored) return stored.userId;
  }
  return suggestManagerUserId(member, members);
}

export function requiredManagerLabel(member: OrganizationMember): string | null {
  const level = member.positionLevel;
  if (level == null || level <= 1) return null;
  return "manager";
}

/** Detect whether assigning `managerUserId` to `userId` would create a cycle. */
export function wouldCreateManagerCycle(
  userId: number,
  managerUserId: number | null,
  members: OrganizationMember[],
): boolean {
  if (managerUserId == null) return false;
  if (managerUserId === userId) return true;

  const byId = new Map(members.map((member) => [member.userId, member]));
  let current: number | null = managerUserId;
  const seen = new Set<number>();

  while (current != null) {
    if (current === userId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    const row = byId.get(current);
    current = row?.managerUserId ?? null;
  }

  return false;
}

/**
 * Resolve which manager user id to store.
 * `undefined` means "auto-suggest"; `null` means "cleared in the form".
 * Positions that require a manager still auto-suggest when the form clears it
 * (e.g. Supervisor reports to General Manager).
 */
export function resolveAssignedManagerId(
  member: OrganizationMember,
  members: OrganizationMember[],
  requestedManagerId: number | null | undefined,
): number | null {
  let managerId =
    requestedManagerId === undefined
      ? suggestManagerUserId(member, members)
      : requestedManagerId;

  if (managerId == null && requiredManagerLabel(member)) {
    managerId = suggestManagerUserId(member, members);
  }

  return managerId;
}

export function isValidManagerAssignment(
  member: OrganizationMember,
  manager: OrganizationMember | null,
): { ok: true } | { ok: false; error: string } {
  if (!manager) {
    if (member.positionLevel != null && member.positionLevel > 1) {
      return { ok: false, error: "A manager is required for this position." };
    }
    return { ok: true };
  }

  if (manager.userId === member.userId) {
    return { ok: false, error: "An employee cannot be their own manager." };
  }

  if (
    member.positionLevel != null &&
    manager.positionLevel != null &&
    manager.positionLevel >= member.positionLevel
  ) {
    return {
      ok: false,
      error: "Manager position level must be higher than the employee position.",
    };
  }

  return { ok: true };
}
