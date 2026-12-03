export type StaffSeat = {
  userId: number;
  positionId: number | null;
  positionNameEn: string | null;
  positionLevel: number | null;
  divisionId: number | null;
  employmentStatus: string | null;
  managerUserId: number | null;
};

export type ReportMove = {
  userId: number;
  managerUserId: number;
};

function isStaffSeat(seat: StaffSeat): boolean {
  const name = seat.positionNameEn?.trim().toLowerCase() ?? "";
  return (
    seat.employmentStatus === "Active" &&
    seat.positionId != null &&
    seat.divisionId != null &&
    name.endsWith("staff")
  );
}

function sameSeat(left: StaffSeat, right: StaffSeat): boolean {
  return left.positionId === right.positionId && left.divisionId === right.divisionId;
}

/**
 * When a division Staff seat changes, move that person's direct reports.
 * One remaining Staff in the same seat receives them.
 * Several remaining Staff are left untouched until the replacement is saved.
 * Saving the new Staff pulls active lower-level people in that division whose
 * manager is not another active Staff.
 */
export function planStaffReportMoves(
  saved: StaffSeat,
  previous: StaffSeat | null,
  members: StaffSeat[],
): ReportMove[] {
  const moves: ReportMove[] = [];
  const moved = new Set<number>();

  const wasStaff = previous != null && isStaffSeat(previous);
  const stillSameSeat = wasStaff && isStaffSeat(saved) && sameSeat(saved, previous);
  if (wasStaff && previous && !stillSameSeat) {
    const candidates = members.filter(
      (member) =>
        member.userId !== saved.userId &&
        isStaffSeat(member) &&
        member.positionId === previous.positionId &&
        member.divisionId === previous.divisionId,
    );
    if (candidates.length === 1) {
      const nextManagerId = candidates[0].userId;
      for (const report of members) {
        if (report.userId === nextManagerId) continue;
        if (report.employmentStatus !== "Active") continue;
        if (report.managerUserId !== saved.userId) continue;
        moves.push({ userId: report.userId, managerUserId: nextManagerId });
        moved.add(report.userId);
      }
    }
  }

  if (!isStaffSeat(saved) || saved.divisionId == null || saved.positionLevel == null) {
    return moves;
  }

  const otherStaffIds = new Set(
    members
      .filter(
        (member) =>
          member.userId !== saved.userId &&
          isStaffSeat(member) &&
          member.divisionId === saved.divisionId,
      )
      .map((member) => member.userId),
  );

  for (const person of members) {
    if (moved.has(person.userId) || person.userId === saved.userId) continue;
    if (person.employmentStatus !== "Active") continue;
    if (person.divisionId !== saved.divisionId) continue;
    if (person.positionLevel == null || person.positionLevel <= saved.positionLevel) continue;
    if (person.managerUserId === saved.userId) continue;
    if (person.managerUserId != null && otherStaffIds.has(person.managerUserId)) continue;
    moves.push({ userId: person.userId, managerUserId: saved.userId });
  }

  return moves;
}
