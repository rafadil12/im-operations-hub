import { eachDate } from "@/lib/dateRange";
import type {
  OrganizationAttendanceRow,
  OrganizationChart,
  OrganizationChartNode,
  OrganizationDepartmentSummary,
  OrganizationEmployeeRow,
  OrganizationOverviewMetrics,
} from "./types";
import { isAttendanceStaffRow, isDirectoryStaffRow, isOrgChartStaffRow } from "./staffFilters";

const DIVISION_ORDER = ["MES", "IT", "Intelligent Logistics"] as const;
const PRESENT_VALUES = new Set(["10.5", "8", "4"]);
const LEAVE_VALUES = new Set(["AL", "MC", "UPL"]);

function normalizeDivisionName(name: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (trimmed === "IT Infrastructure") return "IT";
  return trimmed;
}

function personLabel(row: OrganizationEmployeeRow): { nameEn: string; nameCn: string } {
  const nameEn = row.name_en?.trim() || row.name_cn?.trim() || row.employee_no;
  const nameCn = row.name_cn?.trim() || row.name_en?.trim() || row.employee_no;
  return { nameEn, nameCn };
}

function roleLabel(row: OrganizationEmployeeRow): { roleEn: string; roleCn: string } {
  const roleEn = row.position_name_en?.trim() || "Personel";
  const roleCn = row.position_name_cn?.trim() || row.position_name_en?.trim() || "人员";
  return { roleEn, roleCn };
}

function toUserId(row: OrganizationEmployeeRow): number | null {
  if (row.user_id == null) return null;
  const value = Number(row.user_id);
  return Number.isFinite(value) ? value : null;
}

function buildOrgChart(employees: OrganizationEmployeeRow[]): OrganizationChart {
  const people = employees.filter(isOrgChartStaffRow);
  const byUserId = new Map<number, OrganizationEmployeeRow>();
  for (const row of people) {
    const userId = toUserId(row);
    if (userId != null) byUserId.set(userId, row);
  }

  const nodes: OrganizationChartNode[] = [];
  const divisionNodeIds = new Map<string, string>();

  function divisionParentKey(managerId: number | null, division: string): string {
    return `${managerId ?? "root"}:${division}`;
  }

  function ensureDivisionNode(
    division: string,
    managerId: number | null,
  ): string {
    const key = divisionParentKey(managerId, division);
    const existing = divisionNodeIds.get(key);
    if (existing) return existing;

    const id = `division:${key}`;
    divisionNodeIds.set(key, id);
    nodes.push({
      id,
      parentId: managerId != null && byUserId.has(managerId) ? `person:${managerId}` : null,
      nameEn: division,
      nameCn: division,
      roleEn: "",
      roleCn: "",
      kind: "division",
      division,
    });
    return id;
  }

  // Roots first (no visible manager), then everyone else in name order.
  const ordered = [...people].sort((left, right) => {
    const leftId = toUserId(left) ?? 0;
    const rightId = toUserId(right) ?? 0;
    const leftManager =
      left.manager_id != null && byUserId.has(Number(left.manager_id))
        ? Number(left.manager_id)
        : null;
    const rightManager =
      right.manager_id != null && byUserId.has(Number(right.manager_id))
        ? Number(right.manager_id)
        : null;
    const leftRoot = leftManager == null ? 0 : 1;
    const rightRoot = rightManager == null ? 0 : 1;
    if (leftRoot !== rightRoot) return leftRoot - rightRoot;
    return (left.name_en ?? left.employee_no).localeCompare(
      right.name_en ?? right.employee_no,
    ) || leftId - rightId;
  });

  const supervisorId = (() => {
    const supervisors = people.filter(
      (row) => row.position_name_en?.trim().toLowerCase() === "supervisor",
    );
    if (supervisors.length === 1) return toUserId(supervisors[0]);
    const supervisorIds = new Set(
      supervisors
        .map((row) => toUserId(row))
        .filter((id): id is number => id != null),
    );
    const linked = people.find(
      (row) => row.manager_id != null && supervisorIds.has(Number(row.manager_id)),
    );
    if (linked?.manager_id != null) return Number(linked.manager_id);
    return supervisors[0] ? toUserId(supervisors[0]) : null;
  })();
  const levelByDivision = new Map<string, number>();
  for (const row of ordered) {
    const division = normalizeDivisionName(row.division_name_en);
    const level = row.position_level == null ? 99 : Number(row.position_level);
    if (!division) continue;
    const current = levelByDivision.get(division);
    if (current == null || level < current) levelByDivision.set(division, level);
  }

  for (const row of ordered) {
    const userId = toUserId(row);
    if (userId == null) continue;

    const names = personLabel(row);
    const roles = roleLabel(row);
    const division = normalizeDivisionName(row.division_name_en);
    const managerId =
      row.manager_id != null && byUserId.has(Number(row.manager_id))
        ? Number(row.manager_id)
        : null;
    const manager = managerId != null ? byUserId.get(managerId) : null;
    const managerDivision = manager
      ? normalizeDivisionName(manager.division_name_en)
      : null;

    let parentId: string | null =
      managerId != null ? `person:${managerId}` : null;

    // Insert a division box when crossing from cross-division / other division into a division.
    if (
      division &&
      (manager == null || !managerDivision || managerDivision !== division)
    ) {
      const anchor = managerId ?? supervisorId;
      parentId = ensureDivisionNode(division, anchor);
    }

    const leadLevel = division ? levelByDivision.get(division) : null;
    const level = row.position_level == null ? 99 : Number(row.position_level);
    const leadPeers = division
      ? ordered.filter(
          (person) =>
            normalizeDivisionName(person.division_name_en) === division &&
            Number(person.position_level ?? 99) === leadLevel,
        )
      : [];
    const staffLead = row.position_name_en?.trim().toLowerCase().endsWith("staff") ?? false;
    const isLead =
      Boolean(division) &&
      leadLevel != null &&
      level === leadLevel &&
      (leadPeers.length === 1 || staffLead);

    nodes.push({
      id: `person:${userId}`,
      parentId,
      nameEn: names.nameEn,
      nameCn: names.nameCn,
      roleEn: isLead ? `${roles.roleEn} · Lead` : roles.roleEn,
      roleCn: isLead ? `${roles.roleCn} · 负责人` : roles.roleCn,
      kind: "person",
      division,
      isLead,
    });
  }

  // Fill division role counts after people are known.
  for (const node of nodes) {
    if (node.kind !== "division") continue;
    const count = nodes.filter(
      (candidate) =>
        candidate.kind === "person" && candidate.division === node.division,
    ).length;
    node.roleEn = String(count);
    node.roleCn = String(count);
  }

  return {
    company: "Intelligent Manufacturing Department",
    nodes,
  };
}

function staffEmployeeNos(employees: OrganizationEmployeeRow[]): Set<string> {
  return new Set(employees.filter(isAttendanceStaffRow).map((row) => row.employee_no));
}

function countMonthlyAttendance(
  employees: OrganizationEmployeeRow[],
  attendanceRows: OrganizationAttendanceRow[],
): {
  presentCount: number;
  absentCount: number;
  onLeaveCount: number;
  attendanceRate: number;
} {
  const eligible = staffEmployeeNos(employees);
  let presentCount = 0;
  let absentCount = 0;
  let onLeaveCount = 0;
  let scoredDays = 0;

  for (const row of attendanceRows) {
    if (!eligible.has(row.employee_no)) continue;

    const value = row.attendance_value;
    if (PRESENT_VALUES.has(value)) {
      presentCount += 1;
      scoredDays += 1;
    } else if (value === "A") {
      absentCount += 1;
      scoredDays += 1;
    } else if (LEAVE_VALUES.has(value)) {
      onLeaveCount += 1;
      scoredDays += 1;
    }
  }

  const attendanceRate =
    scoredDays > 0 ? Math.round((presentCount / scoredDays) * 1000) / 10 : 0;

  return { presentCount, absentCount, onLeaveCount, attendanceRate };
}

function monthContext(reference = new Date()) {
  const year = reference.getFullYear();
  const month = reference.getMonth() + 1;
  const totalDays = new Date(year, month, 0).getDate();
  const dayKeys = Array.from({ length: totalDays }, (_, index) => {
    const day = index + 1;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });

  return { totalDays, dayKeys };
}

function dateRangeContext(input: {
  startDate?: string;
  endDate?: string;
  referenceDate?: Date;
}) {
  if (
    input.startDate &&
    input.endDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.endDate) &&
    input.startDate <= input.endDate
  ) {
    const dayKeys = eachDate({
      start: `${input.startDate} 00:00:00`,
      end: `${input.endDate} 23:59:59`,
    });
    return { totalDays: dayKeys.length, dayKeys };
  }

  return monthContext(input.referenceDate);
}

function buildDepartmentPerformance(
  employees: OrganizationEmployeeRow[],
  attendanceRows: OrganizationAttendanceRow[],
  dayKeys: string[],
): OrganizationDepartmentSummary[] {
  const attendanceMap = new Map<string, string>();
  for (const row of attendanceRows) {
    attendanceMap.set(
      `${row.employee_no}|${String(row.attendance_date).slice(0, 10)}`,
      row.attendance_value,
    );
  }

  const map = new Map<string, Omit<OrganizationDepartmentSummary, "attendanceRate">>();

  for (const employee of employees) {
    if (!isAttendanceStaffRow(employee)) continue;
    if (employee.position_id == null) continue;

    const department = normalizeDivisionName(employee.division_name_en);
    if (!department) continue;

    const current = map.get(department) ?? {
      department,
      employees: 0,
      present: 0,
      leave: 0,
      mc: 0,
      upl: 0,
      absent: 0,
    };

    current.employees += 1;

    for (const dayKey of dayKeys) {
      const value = attendanceMap.get(`${employee.employee_no}|${dayKey}`);
      if (!value) continue;

      if (PRESENT_VALUES.has(value)) {
        current.present += 1;
      } else if (value === "AL") {
        current.leave += 1;
      } else if (value === "MC") {
        current.mc += 1;
      } else if (value === "UPL") {
        current.upl += 1;
      } else if (value === "A") {
        current.absent += 1;
      }
    }

    map.set(department, current);
  }

  const orderIndex = (name: string) => {
    const index = DIVISION_ORDER.indexOf(name as (typeof DIVISION_ORDER)[number]);
    return index === -1 ? DIVISION_ORDER.length : index;
  };

  return Array.from(map.values())
    .map((item) => {
      const scoredDays = item.present + item.leave + item.mc + item.upl + item.absent;
      return {
        ...item,
        attendanceRate:
          scoredDays > 0 ? Math.round((item.present / scoredDays) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => orderIndex(a.department) - orderIndex(b.department));
}

export function computeOrganizationOverviewMetrics(input: {
  employees: OrganizationEmployeeRow[];
  attendanceRows: OrganizationAttendanceRow[];
  referenceDate?: Date;
  startDate?: string;
  endDate?: string;
}): OrganizationOverviewMetrics {
  const directoryStaff = input.employees.filter(isDirectoryStaffRow);
  const monthly = countMonthlyAttendance(input.employees, input.attendanceRows);
  const { dayKeys } = dateRangeContext({
    startDate: input.startDate,
    endDate: input.endDate,
    referenceDate: input.referenceDate,
  });

  return {
    totalPersonel: directoryStaff.length,
    presentCount: monthly.presentCount,
    absentCount: monthly.absentCount,
    onLeaveCount: monthly.onLeaveCount,
    attendanceRate: monthly.attendanceRate,
    orgChart: buildOrgChart(input.employees),
    departmentPerformance: buildDepartmentPerformance(
      input.employees,
      input.attendanceRows,
      dayKeys,
    ),
  };
}
