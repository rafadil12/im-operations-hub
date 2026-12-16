/** Reports To choices restored from Employee Management hierarchy rules. */

export type ReportsToCandidate = {
  userId: number;
  positionNameEn: string | null;
  divisionId: number | null;
};

export function isSupervisorPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "supervisor";
}

export function isGeneralManagerPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "general manager";
}

export function isStaffPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase().endsWith("staff") ?? false;
}

export function isTechnicianPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase().endsWith("technician") ?? false;
}

export function sameDivisionId(
  left: number | null | undefined,
  right: number | null | undefined,
): boolean {
  return (left ?? null) === (right ?? null);
}

/** GM has no Reports To. */
export function positionHasReportsTo(positionNameEn: string | null | undefined): boolean {
  return !isGeneralManagerPositionName(positionNameEn);
}

export function isEligibleReportsToCandidate(
  candidate: ReportsToCandidate,
  selectedPositionName: string | null | undefined,
  employeeDivisionId: number | null,
): boolean {
  if (isSupervisorPositionName(selectedPositionName)) {
    return isGeneralManagerPositionName(candidate.positionNameEn);
  }
  if (isTechnicianPositionName(selectedPositionName)) {
    return (
      isStaffPositionName(candidate.positionNameEn) &&
      sameDivisionId(candidate.divisionId, employeeDivisionId)
    );
  }
  if (isStaffPositionName(selectedPositionName)) {
    return isSupervisorPositionName(candidate.positionNameEn);
  }
  return true;
}

export function findGeneralManagerUserId(
  candidates: ReportsToCandidate[],
  excludeUserId?: number | null,
): number | null {
  const gm = candidates.find(
    (candidate) =>
      candidate.userId !== excludeUserId &&
      isGeneralManagerPositionName(candidate.positionNameEn),
  );
  return gm?.userId ?? null;
}

export function resolveReportsToAfterPositionChange(input: {
  positionNameEn: string | null;
  currentManagerId: number | null;
  employeeUserId: number | null;
  employeeDivisionId: number | null;
  candidates: ReportsToCandidate[];
}): number | null {
  if (!positionHasReportsTo(input.positionNameEn)) return null;

  const stillValid = input.candidates.some(
    (candidate) =>
      candidate.userId !== input.employeeUserId &&
      candidate.userId === input.currentManagerId &&
      isEligibleReportsToCandidate(
        candidate,
        input.positionNameEn,
        input.employeeDivisionId,
      ),
  );
  if (stillValid) return input.currentManagerId;

  if (isSupervisorPositionName(input.positionNameEn)) {
    return findGeneralManagerUserId(input.candidates, input.employeeUserId);
  }
  return null;
}
