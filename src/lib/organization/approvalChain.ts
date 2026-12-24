import { execute, query } from "@/lib/db";
import {
  isValidManagerAssignment,
  requiredManagerLabel,
  resolveAssignedManagerId,
  resolveLeaveApproverUserId,
  resolveManagerUserId,
  suggestManagerUserId,
  wouldCreateManagerCycle,
  type OrganizationMember,
} from "./approvalRules";
import { planStaffReportMoves, type StaffSeat } from "./staffReplacement";

export type { OrganizationMember } from "./approvalRules";
export {
  isSupervisorPosition,
  resolveAssignedManagerId,
  resolveLeaveApproverUserId,
  resolveManagerUserId,
  suggestManagerUserId,
  wouldCreateManagerCycle,
  isValidManagerAssignment,
} from "./approvalRules";

export async function loadOrganizationMembers(): Promise<OrganizationMember[]> {
  const rows = await query<
    {
      user_id: number;
      employee_no: string;
      name_en: string | null;
      name_cn: string | null;
      position_name_en: string | null;
      position_id: number | null;
      position_level: number | null;
      division_id: number | null;
      employment_status: string | null;
      manager_id: number | null;
    }[]
  >(
    `
      SELECT
        u.id AS user_id,
        u.employee_no,
        u.name_en,
        u.name_cn,
        p.name_en AS position_name_en,
        p.id AS position_id,
        p.level AS position_level,
        COALESCE(p.division_id, u.division_id) AS division_id,
        eo.employment_status,
        eo.manager_id
      FROM users u
      INNER JOIN employee_organization eo
        ON eo.user_id = u.id
      LEFT JOIN positions p
        ON p.id = eo.position_id
      WHERE u.employee_no <> 'SUPERADMIN'
    `,
  );

  return rows.map((row) => ({
    userId: Number(row.user_id),
    employeeNo: row.employee_no,
    nameEn: row.name_en,
    nameCn: row.name_cn,
    positionNameEn: row.position_name_en,
    positionId: row.position_id == null ? null : Number(row.position_id),
    positionLevel: row.position_level == null ? null : Number(row.position_level),
    divisionId: row.division_id == null ? null : Number(row.division_id),
    employmentStatus: row.employment_status,
    managerUserId: row.manager_id == null ? null : Number(row.manager_id),
  }));
}

export async function loadLeaveApproversByEmployeeNo(): Promise<
  Map<string, OrganizationMember | null>
> {
  const members = await loadOrganizationMembers();
  const byId = new Map(members.map((member) => [member.userId, member]));
  const approvers = new Map<string, OrganizationMember | null>();

  for (const member of members) {
    const approverId = resolveLeaveApproverUserId(member, members);
    approvers.set(member.employeeNo, approverId == null ? null : (byId.get(approverId) ?? null));
  }

  return approvers;
}

export async function loadApprovalManagersByEmployeeNo(): Promise<
  Map<string, OrganizationMember | null>
> {
  const members = await loadOrganizationMembers();
  const byId = new Map(members.map((member) => [member.userId, member]));
  const managers = new Map<string, OrganizationMember | null>();

  for (const member of members) {
    const managerId = resolveManagerUserId(member, members);
    managers.set(member.employeeNo, managerId == null ? null : (byId.get(managerId) ?? null));
  }

  return managers;
}

export async function resolveAutomaticManagerId(
  userId: number,
  positionId: number | null,
): Promise<number | null> {
  if (positionId == null) return null;

  const positionRows = await query<
    { name_en: string; division_id: number | null; level: number | null }[]
  >(
    `
      SELECT name_en, division_id, level
      FROM positions
      WHERE id = ?
      LIMIT 1
    `,
    [positionId],
  );

  if (!positionRows.length) {
    throw new Error("Selected position was not found.");
  }

  const position = positionRows[0];
  const members = await loadOrganizationMembers();
  const existing = members.find((member) => member.userId === userId);
  const managerId = suggestManagerUserId(
    {
      userId,
      employeeNo: existing?.employeeNo ?? "",
      nameEn: null,
      nameCn: null,
      positionNameEn: position.name_en,
      positionLevel: position.level == null ? null : Number(position.level),
      divisionId: position.division_id == null ? null : Number(position.division_id),
      employmentStatus: "Active",
      managerUserId: null,
    },
    members,
  );

  const requiredLabel = requiredManagerLabel({
    userId,
    employeeNo: "",
    nameEn: null,
    nameCn: null,
    positionNameEn: position.name_en,
    positionLevel: position.level == null ? null : Number(position.level),
    divisionId: position.division_id == null ? null : Number(position.division_id),
    employmentStatus: "Active",
  });

  if (requiredLabel && managerId == null) {
    throw new Error("A suitable manager was not found for this position.");
  }

  return managerId;
}

export async function resolveAndValidateManagerId(input: {
  userId: number;
  positionId: number | null;
  requestedManagerId: number | null | undefined;
}): Promise<number | null> {
  const { userId, positionId, requestedManagerId } = input;
  const members = await loadOrganizationMembers();

  let positionNameEn: string | null = null;
  let positionLevel: number | null = null;
  let divisionId: number | null = null;

  if (positionId != null) {
    const positionRows = await query<
      { name_en: string; division_id: number | null; level: number | null }[]
    >(
      `
        SELECT name_en, division_id, level
        FROM positions
        WHERE id = ?
        LIMIT 1
      `,
      [positionId],
    );
    if (!positionRows.length) {
      throw new Error("Selected position was not found.");
    }
    positionNameEn = positionRows[0].name_en;
    positionLevel =
      positionRows[0].level == null ? null : Number(positionRows[0].level);
    divisionId =
      positionRows[0].division_id == null
        ? null
        : Number(positionRows[0].division_id);
  }

  const existing = members.find((member) => member.userId === userId);
  const member: OrganizationMember = {
    userId,
    employeeNo: existing?.employeeNo ?? "",
    nameEn: existing?.nameEn ?? null,
    nameCn: existing?.nameCn ?? null,
    positionNameEn,
    positionLevel,
    divisionId,
    employmentStatus: existing?.employmentStatus ?? "Active",
    managerUserId: existing?.managerUserId ?? null,
  };

  const managerId = resolveAssignedManagerId(member, members, requestedManagerId);

  if (managerId == null) {
    const validation = isValidManagerAssignment(member, null);
    if (!validation.ok) throw new Error(validation.error);
    return null;
  }

  const manager = members.find((candidate) => candidate.userId === managerId) ?? null;
  if (!manager) {
    throw new Error("Selected manager was not found.");
  }

  const validation = isValidManagerAssignment(member, manager);
  if (!validation.ok) throw new Error(validation.error);

  if (wouldCreateManagerCycle(userId, managerId, members)) {
    throw new Error("Selected manager would create a reporting cycle.");
  }

  return managerId;
}

function toStaffSeat(member: OrganizationMember): StaffSeat {
  return {
    userId: member.userId,
    positionId: member.positionId ?? null,
    positionNameEn: member.positionNameEn,
    positionLevel: member.positionLevel,
    divisionId: member.divisionId,
    employmentStatus: member.employmentStatus,
    managerUserId: member.managerUserId ?? null,
  };
}

export async function readStaffSeat(userId: number): Promise<StaffSeat | null> {
  const members = await loadOrganizationMembers();
  const member = members.find((row) => row.userId === userId);
  return member ? toStaffSeat(member) : null;
}

export async function applyStaffReplacement(
  userId: number,
  previous: StaffSeat | null,
): Promise<void> {
  const members = (await loadOrganizationMembers()).map(toStaffSeat);
  const saved = members.find((member) => member.userId === userId);
  if (!saved) return;

  const moves = planStaffReportMoves(saved, previous, members);
  for (const move of moves) {
    await execute(
      `UPDATE employee_organization SET manager_id = ? WHERE user_id = ?`,
      [move.managerUserId, move.userId],
    );
  }
}
