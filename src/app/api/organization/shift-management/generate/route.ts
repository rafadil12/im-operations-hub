import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { execute, query } from "@/lib/db";
import { recordOrganization, shiftRosterEvent } from "@/lib/logs-center/organizationRemark";
import { suppressLogsCenter } from "@/lib/logs-center/record";
import { isWithinAttendanceRange, toDateOnly } from "@/lib/organization/employmentEnd";
import {
  buildPublicHolidayMap,
  type PublicHolidayRow,
} from "@/lib/organization/publicHolidays";
import {
  fixedDayValue,
  usesNewFixedRules,
  type FixedTemplate,
} from "@/lib/organization/shiftTemplate";

export const dynamic = "force-dynamic";

type ShiftCode = "D/S" | "N/S" | "1" | "4";
type ScheduleType = "D" | "N" | "1" | "4" | "OFF";

type EmployeeRow = {
  employee_organization_id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  employment_status: string | null;
  join_date: string | null;
  attendance_end_date: string | null;
};

type AssignmentRow = {
  id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  shift_code: ShiftCode;
  is_excluded: number | boolean;
};

type RotationRuleRow = {
  id: number;
  rule_name: string;
  rotation_type: string;
  effective_date: string;
  first_rotation_day: number;
  second_rotation_day: number;
  transition_off_days: number;
  is_active: number | boolean;
};

type RotationMemberRow = {
  id: number;
  rotation_rule_id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  pair_group: string;
  rotation_day: number | null;
  initial_shift: ShiftCode;
  rotation_order: number;
  is_active: number | boolean;
};

type OffDayRow = {
  id: number;
  employee_organization_id: number;
  employee_no: string;
  off_date: string;
  is_fixed: number | boolean;
};

type ShiftBalance = { dayCount: number; nightCount: number; totalCount: number; difference: number };

type MonthlyShiftCount = { dayCount: number; nightCount: number };

type ChangeEvent = {
  employee_no: string;
  change_date: string;
  from_shift: ShiftCode;
  to_shift: ShiftCode;
  off_date: string | null;
  rotation_rule_id: number | null;
};

function toBoolean(value: unknown) {
  return value === true || value === 1 || value === "1";
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function makeDate(year: number, month: number, day: number) {
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function addDays(date: Date, amount: number) {
  return makeDate(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate() + amount,
  );
}

function dateSerial(date: Date) {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000,
  );
}

function parseSqlDate(value: string) {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return makeDate(year, month, day);
}

function getPairState(
  members: RotationMemberRow[],
  state: Record<string, ShiftCode>,
) {
  if (members.length !== 2) return null;

  const first = members.find((member) => member.rotation_order === 1);
  const second = members.find((member) => member.rotation_order === 2);

  if (!first || !second) return null;

  const firstShift = state[first.employee_no];
  const secondShift = state[second.employee_no];

  if (!firstShift || !secondShift || firstShift === secondShift) return null;

  return {
    nightEmployee:
      firstShift === "N/S" ? first.employee_no : second.employee_no,
    dayEmployee:
      firstShift === "D/S" ? first.employee_no : second.employee_no,
  };
}

async function loadEmployees() {
  return query<EmployeeRow[]>(`
    SELECT
      eo.id AS employee_organization_id,
      u.employee_no,
      u.name_en,
      u.name_cn,
      eo.employment_status,
      eo.join_date,
      eo.attendance_end_date
    FROM employee_organization eo
    INNER JOIN users u
      ON u.id = eo.user_id
    WHERE eo.employment_status = 'Active'
      AND COALESCE(eo.include_in_schedule, 1) = 1
      AND u.employee_no IS NOT NULL
      AND u.employee_no <> 'SUPERADMIN'
    ORDER BY u.employee_no ASC
  `);
}

async function loadAssignments() {
  return query<AssignmentRow[]>(`
    SELECT
      sa.id,
      sa.employee_organization_id,
      u.employee_no,
      u.name_en,
      u.name_cn,
      sa.shift_code,
      sa.is_excluded
    FROM shift_assignments sa
    INNER JOIN employee_organization eo
      ON eo.id = sa.employee_organization_id
    INNER JOIN users u
      ON u.id = eo.user_id
    ORDER BY u.employee_no ASC
  `);
}

async function loadRotationRule() {
  const rows = await query<RotationRuleRow[]>(`
    SELECT
      id,
      rule_name,
      rotation_type,
      effective_date,
      first_rotation_day,
      second_rotation_day,
      transition_off_days,
      is_active
    FROM shift_rotation_rules
    WHERE is_active = 1
    ORDER BY id DESC
    LIMIT 1
  `);

  return rows[0] ?? null;
}

async function loadRotationMembers(ruleId: number) {
  return query<RotationMemberRow[]>(`
    SELECT
      srm.id,
      srm.rotation_rule_id,
      srm.employee_organization_id,
      u.employee_no,
      u.name_en,
      u.name_cn,
      srm.pair_group,
      srm.rotation_day,
      srm.initial_shift,
      srm.rotation_order,
      srm.is_active
    FROM shift_rotation_members srm
    INNER JOIN employee_organization eo
      ON eo.id = srm.employee_organization_id
    INNER JOIN users u
      ON u.id = eo.user_id
    WHERE srm.rotation_rule_id = ?
      AND srm.is_active = 1
    ORDER BY srm.pair_group ASC, srm.rotation_order ASC, srm.id ASC
  `, [ruleId]);
}

async function loadFixedOffDays(startDate: string, nextMonthDate: string) {
  return query<OffDayRow[]>(`
    SELECT
      pod.id,
      pod.employee_organization_id,
      u.employee_no,
      pod.off_date,
      pod.shift_code,
      pod.is_fixed
    FROM personal_off_days pod
    INNER JOIN employee_organization eo
      ON eo.id = pod.employee_organization_id
    INNER JOIN users u
      ON u.id = eo.user_id
    WHERE pod.off_date >= ?
      AND pod.off_date < DATE_ADD(?, INTERVAL 1 MONTH)
    AND pod.is_fixed = 1
  `, [startDate, nextMonthDate]);
}

async function loadPreviousRotationState(
  year: number,
  month: number,
  rotationMembers: RotationMemberRow[],
): Promise<Record<string, ShiftCode>> {
  const targetStart = makeDate(year, month, 1);
  const previousMonthEnd = addDays(targetStart, -1);

  const employeeNos = rotationMembers.map((member) => member.employee_no);

  if (employeeNos.length === 0) {
    return {};
  }

  const placeholders = employeeNos.map(() => "?").join(", ");

  const rows = await query<{
    employee_no: string;
    schedule_date: string;
    shift_code: ShiftCode;
  }[]>(
    `
      SELECT
        ss.employee_no,
        ss.schedule_date,
        ss.shift_code
      FROM shift_schedules ss
      INNER JOIN (
        SELECT
          employee_no,
          MAX(schedule_date) AS max_schedule_date
        FROM shift_schedules
        WHERE schedule_date <= ?
          AND employee_no IN (${placeholders})
          AND shift_code IN ('D/S', 'N/S')
        GROUP BY employee_no
      ) latest
        ON latest.employee_no = ss.employee_no
       AND latest.max_schedule_date = ss.schedule_date
      WHERE ss.employee_no IN (${placeholders})
        AND ss.shift_code IN ('D/S', 'N/S')
      ORDER BY ss.employee_no ASC
    `,
    [
      dateKey(
        previousMonthEnd.getFullYear(),
        previousMonthEnd.getMonth() + 1,
        previousMonthEnd.getDate(),
      ),
      ...employeeNos,
      ...employeeNos,
    ],
  );

  const state: Record<string, ShiftCode> = {};

  for (const row of rows) {
    state[row.employee_no] = row.shift_code;
  }

  return state;
}

async function loadPreviousShiftBalance(
  year: number,
  month: number,
  employees: EmployeeRow[],
  effectiveDate: Date,
): Promise<Record<string, ShiftBalance>> {
  const targetStart = makeDate(year, month, 1);
  const previousEnd = addDays(targetStart, -1);
  const employeeNos = employees.map((employee) => employee.employee_no);

  if (employeeNos.length === 0) return {};

  const placeholders = employeeNos.map(() => '?').join(', ');

  const rows = await query<{
    employee_no: string;
    shift_code: ShiftCode | null;
    schedule_type: ScheduleType;
  }[]>(
    `
      SELECT
        employee_no,
        shift_code,
        schedule_type
      FROM shift_schedules
      WHERE schedule_date >= ?
        AND schedule_date <= ?
        AND employee_no IN (${placeholders})
        AND schedule_type IN ('D', 'N', 'OFF')
    `,
    [
      dateKey(
        effectiveDate.getFullYear(),
        effectiveDate.getMonth() + 1,
        effectiveDate.getDate(),
      ),
      dateKey(
        previousEnd.getFullYear(),
        previousEnd.getMonth() + 1,
        previousEnd.getDate(),
      ),
      ...employeeNos,
    ],
  );

  const result: Record<string, ShiftBalance> = {};
  for (const employeeNo of employeeNos) {
    result[employeeNo] = {
      dayCount: 0,
      nightCount: 0,
      totalCount: 0,
      difference: 0,
    };
  }

  for (const row of rows) {
    const entry = result[row.employee_no];
    if (!entry) continue;

    // Fairness rule:
    // D and OFF both count as DAY.
    // N counts as NIGHT.
    if (row.schedule_type === 'D' || row.schedule_type === 'OFF') {
      entry.dayCount += 1;
      entry.totalCount += 1;
    } else if (row.schedule_type === 'N') {
      entry.nightCount += 1;
      entry.totalCount += 1;
    }
  }

  for (const employeeNo of employeeNos) {
    const entry = result[employeeNo];
    entry.difference = entry.dayCount - entry.nightCount;
  }

  return result;
}

async function loadLastPair0RotationDate(
  beforeDate: string,
  pair0EmployeeNos: string[],
) {
  if (pair0EmployeeNos.length === 0) return null;

  const placeholders = pair0EmployeeNos.map(() => '?').join(', ');

  const rows = await query<{ change_date: string }[]>(
    `
      SELECT MAX(change_date) AS change_date
      FROM shift_schedule_changes
      WHERE change_date < ?
        AND employee_no IN (${placeholders})
        AND from_shift = 'D/S'
        AND to_shift = 'N/S'
    `,
    [beforeDate, ...pair0EmployeeNos],
  );

  return rows[0]?.change_date ? String(rows[0].change_date).slice(0, 10) : null;
}

async function buildSchedule(
  year: number,
  month: number,
  employees: EmployeeRow[],
  assignments: AssignmentRow[],
  rotationMembers: RotationMemberRow[],
  fixedOffDays: OffDayRow[],
  rule: RotationRuleRow,
) {
  const daysInMonth = getDaysInMonth(year, month);
  const targetStart = makeDate(year, month, 1);
  const targetEnd = makeDate(year, month, daysInMonth);
  const effectiveDate = parseSqlDate(rule.effective_date);

  const baseLedger = await loadPreviousShiftBalance(
    year,
    month,
    employees,
    effectiveDate,
  );

  const isBaselineMonth =
    year === effectiveDate.getFullYear() &&
    month === effectiveDate.getMonth() + 1;

  const assignmentByEmployee = new Map(
    assignments.map((row) => [row.employee_no, row]),
  );

  const initialState: Record<string, ShiftCode> = {};
  const excluded = new Set<string>();

  for (const employee of employees) {
    const assignment = assignmentByEmployee.get(employee.employee_no);

    if (assignment) {
      initialState[employee.employee_no] = assignment.shift_code;
      if (toBoolean(assignment.is_excluded)) {
        excluded.add(employee.employee_no);
      }
    }
  }
  const rotatingEmployeeNos = new Set(
  rotationMembers
    .filter(
      (member) =>
        member.is_active &&
        !excluded.has(member.employee_no),
    )
    .map((member) => member.employee_no),
);

  if (isBaselineMonth) {
    for (const member of rotationMembers) {
      if (excluded.has(member.employee_no)) continue;
      initialState[member.employee_no] = member.initial_shift;
    }
  } else {
    const previousState = await loadPreviousRotationState(
      year,
      month,
      rotationMembers,
    );

    for (const member of rotationMembers) {
      if (excluded.has(member.employee_no)) continue;
      initialState[member.employee_no] =
        previousState[member.employee_no] ?? member.initial_shift;
    }
  }

  /*
   * ROTATION PAIR NORMALIZATION
   *
   * Every active rotation pair must start in opposite shifts.
   * If both members accidentally have the same initial / previous shift,
   * Change Shift can never fire because getPairState() rejects same-shift pairs.
   *
   * We preserve rotation_order as the deterministic source of truth:
   *   rotation_order 1 -> D/S
   *   rotation_order 2 -> N/S
   *
   * This fixes the case where a pair such as Aulia/Jose is configured with
   * identical shifts and therefore never rotates, while other pairs happen to
   * work correctly.
   */
  const rotationPairGroups = new Map<string, RotationMemberRow[]>();

  for (const member of rotationMembers) {
    if (excluded.has(member.employee_no)) continue;

    const rows = rotationPairGroups.get(member.pair_group) ?? [];
    rows.push(member);
    rotationPairGroups.set(member.pair_group, rows);
  }

  for (const members of rotationPairGroups.values()) {
    if (members.length !== 2) continue;

    const first = members.find((member) => member.rotation_order === 1);
    const second = members.find((member) => member.rotation_order === 2);

    if (!first || !second) continue;

    const firstShift = initialState[first.employee_no];
    const secondShift = initialState[second.employee_no];

    if (!firstShift || !secondShift || firstShift !== secondShift) continue;

    initialState[first.employee_no] = 'D/S';
    initialState[second.employee_no] = 'N/S';
  }

  const personalOff = new Set(
    fixedOffDays.map(
      (row) =>
        `${row.employee_no}|${String(row.off_date).slice(0, 10)}`,
    ),
  );

  const pairGroups = new Map<string, RotationMemberRow[]>();

  for (const member of rotationMembers) {
    if (excluded.has(member.employee_no)) continue;

    const rows = pairGroups.get(member.pair_group) ?? [];
    rows.push(member);
    pairGroups.set(member.pair_group, rows);
  }

  const pairOrder: Record<string, number> = {
  PAIR_A: 1,
  PAIR_B: 2,
};

const pairs = Array.from(pairGroups.values())
  .filter((rows) => rows.length === 2)
  .sort((a, b) => {
    const groupA = a[0]?.pair_group ?? "";
    const groupB = b[0]?.pair_group ?? "";

    const orderA = pairOrder[groupA] ?? 999;
    const orderB = pairOrder[groupB] ?? 999;

    return (
      orderA - orderB ||
      Math.min(...a.map((row) => row.id)) -
        Math.min(...b.map((row) => row.id))
    );
  });

  const pairEvents = pairs.map((members) => ({ members }));

  if (pairEvents.length === 0) {
    throw new Error(
      'At least one valid rotation pair is required in shift_rotation_members.',
    );
  }

  const monthStartSerial = dateSerial(targetStart);
  const monthEndSerial = dateSerial(targetEnd);

  const cloneLedger = (): Record<string, ShiftBalance> => {
    const result: Record<string, ShiftBalance> = {};

    for (const employee of employees) {
      const source = baseLedger[employee.employee_no];
      result[employee.employee_no] = source
        ? { ...source }
        : {
            dayCount: 0,
            nightCount: 0,
            totalCount: 0,
            difference: 0,
          };
    }

    return result;
  };

  const cloneState = () => ({ ...initialState });

  const dateFromSerial = (serial: number) =>
    addDays(targetStart, serial - monthStartSerial);

  type Wave = {
    anchorSerial: number;
  };

  type SimulationResult = {
    ledger: Record<string, ShiftBalance>;
    state: Record<string, ShiftCode>;
    values: Record<string, ScheduleType[]>;
    changes: ChangeEvent[];
    monthlyShiftCounts: Record<string, MonthlyShiftCount>;
  };

  /*
   * A wave is always one complete chain:
   *
   * Pair A = X
   * Pair B = X + 1
   * Pair C = X + 2
   * ...
   *
   * The chain may cross the month boundary. This is intentional.
   * Example: Pair A on 31 -> Pair B on 01 -> Pair C on 02.
   */
  const buildWaveEvents = (anchorSerial: number) => {
    const events = new Map<number, number[]>();

    for (let pairIndex = 0; pairIndex < pairEvents.length; pairIndex += 1) {
      const serial = anchorSerial + pairIndex;
      const current = events.get(serial) ?? [];
      current.push(pairIndex);
      events.set(serial, current);
    }

    return events;
  };

  const simulatePlan = (waves: Wave[]): SimulationResult => {
    const ledger = cloneLedger();
    const state = cloneState();
    const values: Record<string, ScheduleType[]> = {};
    const changes: ChangeEvent[] = [];
    const monthlyShiftCounts: Record<string, MonthlyShiftCount> = {};

    for (const employee of employees) {
      values[employee.employee_no] = Array.from(
        { length: daysInMonth },
        () => 'OFF' as ScheduleType,
      );
      monthlyShiftCounts[employee.employee_no] = {
        dayCount: 0,
        nightCount: 0,
      };
    }

    const pending = new Map<
      string,
      Array<{ employee_no: string; shift: ShiftCode }>
    >();

    const queueShift = (
      date: Date,
      employeeNo: string,
      shift: ShiftCode,
    ) => {
      const key = dateKey(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
      );
      const rows = pending.get(key) ?? [];
      rows.push({ employee_no: employeeNo, shift });
      pending.set(key, rows);
    };

    const applyPending = (date: Date) => {
      const key = dateKey(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
      );

      const rows = pending.get(key) ?? [];
      for (const row of rows) {
        state[row.employee_no] = row.shift;
      }

      pending.delete(key);
    };

    const plannedEvents = new Map<number, number[]>();

    for (const wave of waves) {
      const waveEvents = buildWaveEvents(wave.anchorSerial);

      for (const [serial, pairIndexes] of waveEvents.entries()) {
        const current = plannedEvents.get(serial) ?? [];
        current.push(...pairIndexes);
        plannedEvents.set(serial, current);
      }
    }

    for (const [serial, pairIndexes] of plannedEvents.entries()) {
      plannedEvents.set(serial, Array.from(new Set(pairIndexes)).sort((a, b) => a - b));
    }

    for (let serial = monthStartSerial; serial <= monthEndSerial; serial += 1) {
      const currentDate = dateFromSerial(serial);
      const currentDay = currentDate.getDate();

      applyPending(currentDate);

      const offToday = new Set<string>();
      const pairIndexes = plannedEvents.get(serial) ?? [];

      for (const pairIndex of pairIndexes) {
        const pair = pairEvents[pairIndex];
        if (!pair) continue;

        const pairState = getPairState(pair.members, state);
        if (!pairState) continue;

        const nightEmployee = pairState.nightEmployee;
        const dayEmployee = pairState.dayEmployee;

        /*
         * Mandatory transition:
         *
         * N/S -> OFF -> D/S
         * D/S -> N/S
         *
         * Never allow N/S -> D/S on the same day.
         */
        if (
          state[nightEmployee] !== 'N/S' ||
          state[dayEmployee] !== 'D/S'
        ) {
          continue;
        }

        offToday.add(nightEmployee);
        state[dayEmployee] = 'N/S';

        const nextDate = addDays(currentDate, 1);
        queueShift(nextDate, nightEmployee, 'D/S');

        changes.push({
          employee_no: dayEmployee,
          change_date: dateKey(
            currentDate.getFullYear(),
            currentDate.getMonth() + 1,
            currentDate.getDate(),
          ),
          from_shift: 'D/S',
          to_shift: 'N/S',
          off_date: null,
          rotation_rule_id: rule.id,
        });

        changes.push({
          employee_no: nightEmployee,
          change_date: dateKey(
            nextDate.getFullYear(),
            nextDate.getMonth() + 1,
            nextDate.getDate(),
          ),
          from_shift: 'N/S',
          to_shift: 'D/S',
          off_date: dateKey(
            currentDate.getFullYear(),
            currentDate.getMonth() + 1,
            currentDate.getDate(),
          ),
          rotation_rule_id: rule.id,
        });
      }

      const index = currentDay - 1;

      for (const employee of employees) {
        const employeeNo = employee.employee_no;

        if (excluded.has(employeeNo)) {
          const assignedShift =
            assignmentByEmployee.get(employeeNo)?.shift_code;

          if (assignedShift === '1' || assignedShift === '4') {
            values[employeeNo][index] = assignedShift;
          } else {
            values[employeeNo][index] =
              state[employeeNo] === 'N/S' ? 'N' : 'D';
          }

          continue;
        }

        const scheduled = offToday.has(employeeNo)
          ? 'OFF'
          : state[employeeNo] === 'N/S'
            ? 'N'
            : 'D';

        values[employeeNo][index] = scheduled;

        const monthlyCount = monthlyShiftCounts[employeeNo];
        if (monthlyCount) {
          if (scheduled === 'D') {
            monthlyCount.dayCount += 1;
          } else if (scheduled === 'N') {
            monthlyCount.nightCount += 1;
          }
        }

        const balance = ledger[employeeNo];
        if (!balance) continue;

        if (scheduled === 'D' || scheduled === 'OFF') {
          balance.dayCount += 1;
          balance.totalCount += 1;
        } else if (scheduled === 'N') {
          balance.nightCount += 1;
          balance.totalCount += 1;
        }

        balance.difference = balance.dayCount - balance.nightCount;
      }
    }

    /*
     * Personal OFF days (personal_off_days) override generated values.
     * The fairness ledger is corrected so an overridden N becomes DAY/OFF.
     */
    for (const employee of employees) {
      for (let day = 1; day <= daysInMonth; day += 1) {
        const key = `${employee.employee_no}|${dateKey(year, month, day)}`;
        if (!personalOff.has(key)) continue;

        const index = day - 1;
        const previous = values[employee.employee_no][index];
        const monthlyCount = monthlyShiftCounts[employee.employee_no];

        if (previous === 'D') {
          if (monthlyCount) monthlyCount.dayCount -= 1;
        } else if (previous === 'N') {
          if (monthlyCount) monthlyCount.nightCount -= 1;

          const balance = ledger[employee.employee_no];
          if (balance) {
            balance.nightCount -= 1;
            balance.dayCount += 1;
            balance.difference = balance.dayCount - balance.nightCount;
          }
        }

        values[employee.employee_no][index] = 'OFF';
      }
    }

    return { ledger, state, values, changes, monthlyShiftCounts };
  };

  const scoreSimulation = (simulation: SimulationResult) => {
    const balances = employees
  .filter((employee) =>
    rotatingEmployeeNos.has(employee.employee_no),
  )
  .map((employee) => simulation.ledger[employee.employee_no])
  .filter(Boolean);

    const absolute = balances.map((item) => Math.abs(item.difference));

    const maxAbsoluteDifference = absolute.length > 0
      ? Math.max(...absolute)
      : 0;

    const totalAbsoluteDifference = absolute.reduce(
      (sum, value) => sum + value,
      0,
    );

    const squaredDifference = balances.reduce(
      (sum, item) => sum + item.difference * item.difference,
      0,
    );

    /*
     * MONTHLY SHIFT RULE
     *
     * A person must NOT be allowed to spend an entire month on only one
     * shift. For normal 30/31-day months, the intended result is roughly
     * 15/15 or 15/16 between D and N. Therefore 16 is the hard maximum for
     * either shift in a generated month.
     *
     * This is evaluated separately from cumulative fairness. Cumulative
     * balance still matters, but it can never override this monthly limit.
     */
    let monthlyOverLimit = 0;
    let monthlyImbalance = 0;
    let monthlyOneShiftOnly = 0;

    for (const employee of employees) {
      const count = simulation.monthlyShiftCounts[employee.employee_no];
      if (!count) continue;

      monthlyOverLimit += Math.max(0, count.dayCount - 16);
      monthlyOverLimit += Math.max(0, count.nightCount - 16);
      monthlyImbalance += Math.abs(count.dayCount - count.nightCount);

      /*
       * Hard fairness signal: a rotating employee should not spend the
       * generated month on only one shift.  This catches the exact 30/0
       * and 0/30 failure mode before cumulative fairness is considered.
       */
      if (count.dayCount === 0 || count.nightCount === 0) {
        monthlyOneShiftOnly += 1;
      }
    }

    return {
      monthlyOverLimit,
      monthlyOneShiftOnly,
      monthlyImbalance,
      maxAbsoluteDifference,
      totalAbsoluteDifference,
      squaredDifference,
    };
  };

  /*
   * FIXED CALENDAR ROTATION WINDOWS
   *
   * Change Shift must stay on the same calendar dates every month:
   *
   *   Wave 1 anchor: day 1 (pairs continue on 2, 3, …)
   *   Wave 2 anchor: day 15 (pairs continue on 16, 17, …)
   *
   * Wave anchors are not re-optimized on regenerate so rotation OFF dates
   * stay stable. Only cross-month continuity may move wave 1 earlier.
   */

  /*
   * FIRST WAVE CONTINUITY
   *
   * A generated month is allowed to inherit a Change Shift wave that actually
   * started in the previous month. This is important because the previous
   * month's response only persists change rows that belong to that month; the
   * future part of a cross-month chain is intentionally generated when the next
   * month is created. The persisted D/S -> N/S change for pair 0 is therefore
   * the reliable hand-off marker between months.
   *
   * If a real pair-0 rotation occurred on the last 2 days of the previous month,
   * we MUST continue that exact wave instead of inventing a new wave on day 1/2.
   * If no such persisted marker exists, the new month starts its own first wave
   * inside the normal day-1/day-2 window.
   */
  const firstPair = pairEvents[0]?.members ?? [];
  const firstPairEmployeeNos = firstPair.map((member) => member.employee_no);
  const lastPair0RotationDate = await loadLastPair0RotationDate(
    dateKey(year, month, 1),
    firstPairEmployeeNos,
  );

  const previousMonthFirstWaveStart = lastPair0RotationDate
    ? parseSqlDate(lastPair0RotationDate)
    : null;

  const continuationAnchorSerial =
    previousMonthFirstWaveStart &&
    dateSerial(previousMonthFirstWaveStart) >=
      dateSerial(addDays(targetStart, -2)) &&
    dateSerial(previousMonthFirstWaveStart) < monthStartSerial
      ? dateSerial(previousMonthFirstWaveStart)
      : null;

 const firstAnchorSerial =
  continuationAnchorSerial ?? monthStartSerial;

/*
 * Try several Wave 2 dates instead of forcing day 15.
 *
 * Example:
 *   anchor 15 -> PAIR_B changes on 16
 *   anchor 16 -> PAIR_B changes on 17
 *   anchor 17 -> PAIR_B changes on 18
 *
 * This allows the generator to correct cumulative D/N imbalance
 * while still keeping the second wave around the normal midpoint.
 */
const candidateSecondAnchors = [
  monthStartSerial + 14, // day 15
  monthStartSerial + 15, // day 16
  monthStartSerial + 16, // day 17
  monthStartSerial + 17, // day 18
].filter(
  (serial) =>
    serial <= monthEndSerial &&
    serial - firstAnchorSerial >= 10,
);

let selectedWaves: Wave[] | null = null;
let finalSimulation: SimulationResult | null = null;
let bestScore:
  | ReturnType<typeof scoreSimulation>
  | null = null;

for (const secondAnchorSerial of candidateSecondAnchors) {
  const candidateWaves: Wave[] = [
    { anchorSerial: firstAnchorSerial },
    { anchorSerial: secondAnchorSerial },
  ];

  const simulation = simulatePlan(candidateWaves);
  const score = scoreSimulation(simulation);

  /*
   * HARD MONTHLY RULE
   * A candidate is invalid when:
   * - D > 16
   * - N > 16
   * - employee has only D
   * - employee has only N
   */
 const monthlyInvalid = employees.some((employee) => {
  if (!rotatingEmployeeNos.has(employee.employee_no)) {
    return false;
  }

  const count =
    simulation.monthlyShiftCounts[employee.employee_no];

  if (!count) return false;

  return (
    count.dayCount > 16 ||
    count.nightCount > 16 ||
    count.dayCount === 0 ||
    count.nightCount === 0
  );
});

  if (monthlyInvalid) {
    continue;
  }

  /*
   * Prefer candidates that produce the smallest cumulative
   * D/N difference for every employee.
   */
  const isBetter =
    !bestScore ||
    score.maxAbsoluteDifference <
      bestScore.maxAbsoluteDifference ||
    (
      score.maxAbsoluteDifference ===
        bestScore.maxAbsoluteDifference &&
      score.totalAbsoluteDifference <
        bestScore.totalAbsoluteDifference
    ) ||
    (
      score.maxAbsoluteDifference ===
        bestScore.maxAbsoluteDifference &&
      score.totalAbsoluteDifference ===
        bestScore.totalAbsoluteDifference &&
      score.squaredDifference <
        bestScore.squaredDifference
    );

  if (isBetter) {
    selectedWaves = candidateWaves;
    finalSimulation = simulation;
    bestScore = score;
  }
}

if (!selectedWaves || !finalSimulation || !bestScore) {
  throw new Error(
    'Unable to find a valid monthly rotation plan within the allowed Change Shift windows.',
  );
}

const waves = selectedWaves;

  /*
   * HARD MONTHLY LIMIT
   * Never return a schedule where one employee has more than 16 D shifts or
   * more than 16 N shifts in the generated month. This prevents the old
   * failure mode where someone stayed on D or N for the whole month.
   */
  const invalidMonthlyShiftEmployees = employees.filter((employee) => {
    const count = finalSimulation.monthlyShiftCounts[employee.employee_no];
    if (!count) return false;

    /*
     * A rotation employee must have both D and N in the generated month.
     * Excluded employees are intentionally not part of the rotation and keep
     * their assigned shift, so they are exempt from this check.
     */
    if (excluded.has(employee.employee_no)) return false;

    return (
      count.dayCount > 16 ||
      count.nightCount > 16 ||
      count.dayCount === 0 ||
      count.nightCount === 0
    );
  });

  if (invalidMonthlyShiftEmployees.length > 0) {
    throw new Error(
      `Monthly rotation balance could not be satisfied for: ${invalidMonthlyShiftEmployees
        .map((employee) => {
          const count = finalSimulation.monthlyShiftCounts[employee.employee_no];
          return `${employee.employee_no} (${count?.dayCount ?? 0}D/${count?.nightCount ?? 0}N)`;
        })
        .join(', ')}. Each rotating employee must have both D and N shifts and at most 16 days on either shift.`,
    );
  }

  const invalidWaveCount = waves.filter((wave) => {
    const waveEvents = buildWaveEvents(wave.anchorSerial);

    for (const [serial, pairIndexes] of waveEvents.entries()) {
      if (serial < monthStartSerial || serial > monthEndSerial) continue;

      for (const pairIndex of pairIndexes) {
        const pair = pairEvents[pairIndex];
        if (!pair) return true;
        if (pair.members.length !== 2) return true;
      }
    }

    return false;
  }).length;

  if (invalidWaveCount > 0) {
    throw new Error('One or more rotation chains are invalid. Check pair configuration.');
  }

  /*
   * The score below is the real fairness result used by the POST response.
   * It is no longer merely an informational value.
   */
  const finalScore = scoreSimulation(finalSimulation);

  const valuesByEmployee = finalSimulation.values;

  const targetStartSerial = monthStartSerial;
  const targetEndSerial = monthEndSerial;

  const filteredChanges = finalSimulation.changes.filter((change) => {
    const changeSerial = dateSerial(parseSqlDate(change.change_date));
    const offSerial = change.off_date
      ? dateSerial(parseSqlDate(change.off_date))
      : null;

    return (
      (changeSerial >= targetStartSerial &&
        changeSerial <= targetEndSerial) ||
      (offSerial !== null &&
        offSerial >= targetStartSerial &&
        offSerial <= targetEndSerial)
    );
  });

  const fairnessByEmployee: Record<string, ShiftBalance> = {};

  for (const employee of employees) {
    const entry = finalSimulation.ledger[employee.employee_no];
    if (!entry) continue;
    fairnessByEmployee[employee.employee_no] = { ...entry };
  }

  return {
    valuesByEmployee,
    rotatingEmployeeNos: Array.from(rotatingEmployeeNos),
    changes: filteredChanges,
    fairnessByEmployee,
    monthlyShiftCounts: finalSimulation.monthlyShiftCounts,
    rotationSummary: {
      waveAnchors: waves.map((wave) =>
        dateKey(
          dateFromSerial(wave.anchorSerial).getFullYear(),
          dateFromSerial(wave.anchorSerial).getMonth() + 1,
          dateFromSerial(wave.anchorSerial).getDate(),
        ),
      ),
      maxAbsoluteDifference: finalScore.maxAbsoluteDifference,
      totalAbsoluteDifference: finalScore.totalAbsoluteDifference,
      squaredDifference: finalScore.squaredDifference,
    },
  };
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftGenerate);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = await request.json();
    const year = Number(body?.year);
    const month = Number(body?.month);

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      return NextResponse.json(
        { success: false, error: "year and month are required." },
        { status: 400 },
      );
    }

    // AUTHORIZATION: the permission organization.shift.generate (checked above).
    // Subordinates are not required.

    // ------------------------------------------------------------
    // MONTH LOCK: only future months may be generated.
    // Once the 1st day of a month arrives, that month is locked.
    // ------------------------------------------------------------

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    const isFutureMonth =
      year > currentYear ||
      (year === currentYear && month > currentMonth);
    const isCurrentMonth = year === currentYear && month === currentMonth;
    const canGenerateCurrent = (gate.account?.permissions ?? []).includes(
      PERMISSIONS.organizationShiftGenerateCurrent,
    );

    if (!isFutureMonth && !(isCurrentMonth && canGenerateCurrent)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This month is already in progress or has passed and can no longer be generated.",
        },
        { status: 409 },
      );
    }

    // Current-month generate only writes from tomorrow onward; today and past days are preserved.
    const minWriteDay = isCurrentMonth ? now.getDate() + 1 : 1;

    const rule = await loadRotationRule();
    if (!rule) {
      return NextResponse.json(
        {
          success: false,
          error: "No active rotation rule was found in shift_rotation_rules.",
        },
        { status: 400 },
      );
    }

    const [employees, assignments, rotationMembers] = await Promise.all([
      loadEmployees(),
      loadAssignments(),
      loadRotationMembers(rule.id),
    ]);

    const monthStart = `${year}-${pad(month)}-01`;
    const offDays = await loadFixedOffDays(monthStart, monthStart);

    const {
      valuesByEmployee,
      rotatingEmployeeNos,
      changes,
      fairnessByEmployee,
      monthlyShiftCounts,
      rotationSummary,
    } = await buildSchedule(
      year,
      month,
      employees,
      assignments,
      rotationMembers,
      offDays,
      rule,
    );

    const rotatingSet = new Set(rotatingEmployeeNos);
    const daysInMonthCount = getDaysInMonth(year, month);

    // Fixed employees (not in the rotation) follow their weekly template (2027+).
    // Blank Sunday is OFF. Personal OFF/1/4 entries below still override this.
    if (usesNewFixedRules(year)) {
      const templateRows = await query<{ employee_no: string; weekday: number; shift_code: string }[]>(
        `SELECT employee_no, weekday, shift_code FROM shift_fixed_templates`,
      );
      const templatesByEmployee = new Map<string, FixedTemplate>();
      for (const row of templateRows) {
        const template = templatesByEmployee.get(row.employee_no) ?? {};
        template[Number(row.weekday)] = row.shift_code;
        templatesByEmployee.set(row.employee_no, template);
      }

      for (const employee of employees) {
        if (rotatingSet.has(employee.employee_no)) continue;
        const values = valuesByEmployee[employee.employee_no];
        if (!values) continue;
        const template = templatesByEmployee.get(employee.employee_no) ?? {};
        for (let day = 1; day <= daysInMonthCount; day++) {
          const weekday = new Date(year, month - 1, day).getDay();
          values[day - 1] = fixedDayValue(weekday, template, String(values[day - 1])) as typeof values[number];
        }
      }
    }

    // National holidays (libur nasional): Fixed employees are OFF on these dates
    // for all years (including 2026).
    // Priority: manual calendar > holiday OFF > Fixed template > default.
    const holidayRows = await query<PublicHolidayRow[]>(
      `
        SELECT holiday_date, name_en, name_cn
        FROM public_holidays
        WHERE holiday_date >= ?
          AND holiday_date < DATE_ADD(?, INTERVAL 1 MONTH)
      `,
      [monthStart, monthStart],
    );
    const holidayMap = buildPublicHolidayMap(holidayRows);
    if (holidayMap.size > 0) {
      for (const employee of employees) {
        if (rotatingSet.has(employee.employee_no)) continue;
        const values = valuesByEmployee[employee.employee_no];
        if (!values) continue;
        for (let day = 1; day <= daysInMonthCount; day++) {
          if (holidayMap.has(dateKey(year, month, day))) {
            values[day - 1] = "OFF" as typeof values[number];
          }
        }
      }
    }

    const personalOverrideByKey = new Map<string, string>(
      offDays.map((row) => [
        `${row.employee_no}|${String(row.off_date).slice(0, 10)}`,
        String((row as { shift_code?: string | null }).shift_code || "OFF"),
      ]),
    );

    for (const row of offDays) {
      const dateStr = String(row.off_date).slice(0, 10);
      const day = Number(dateStr.slice(8, 10));
      if (day < 1 || day > getDaysInMonth(year, month)) continue;

      const values = valuesByEmployee[row.employee_no];
      if (values) {
        const overrideCode = String((row as { shift_code?: string | null }).shift_code || "OFF");
        values[day - 1] = overrideCode as typeof values[number];
      }
    }

    // Fairness is cumulative from the baseline forward.
    // Rotation timing is now calendar-based (month midpoint), not a fixed
    // 15/16 date. OFF counts as DAY for fairness.
    const fairnessValues = Object.values(fairnessByEmployee);
    const maxAbsoluteDifference = fairnessValues.length > 0
      ? Math.max(...fairnessValues.map((item) => Math.abs(item.difference)))
      : 0;
    const isCumulativelyBalanced = maxAbsoluteDifference <= 1;

      // Do NOT delete shift_schedules. Existing rows must be overwritten
      // so their primary key/id remains stable across repeated generation.

    const generatedDiffs: {
      employeeNo: string;
      nameEn: string | null;
      nameCn: string | null;
      date: string;
      from: string;
      to: string;
    }[] = [];

    await suppressLogsCenter(async () => {
      await execute(
        `
          DELETE FROM shift_schedule_changes
          WHERE
            (
              change_date >= ?
              AND change_date < DATE_ADD(?, INTERVAL 1 MONTH)
            )
            OR
            (
              off_date >= ?
              AND off_date < DATE_ADD(?, INTERVAL 1 MONTH)
            )
        `,
        [monthStart, monthStart, monthStart, monthStart],
      );

      // Rows left by employees who are inactive or excluded from the schedule.
      // A leaver keeps the rows up to their attendance_end_date (days worked).
      const scheduledEmployeeNos = employees.map((employee) => employee.employee_no);
      await execute(
        `
          DELETE ss FROM shift_schedules ss
          LEFT JOIN users u ON u.employee_no = ss.employee_no
          LEFT JOIN employee_organization eo ON eo.user_id = u.id
          WHERE ss.schedule_date >= ?
            AND ss.schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
            ${scheduledEmployeeNos.length
              ? `AND ss.employee_no NOT IN (${scheduledEmployeeNos.map(() => "?").join(", ")})`
              : ""}
            AND (eo.attendance_end_date IS NULL OR ss.schedule_date > eo.attendance_end_date)
        `,
        [monthStart, monthStart, ...scheduledEmployeeNos],
      );
      await execute(
        `
          DELETE ss FROM shift_schedules ss
          INNER JOIN users u ON u.employee_no = ss.employee_no
          INNER JOIN employee_organization eo ON eo.user_id = u.id
          WHERE ss.schedule_date >= ?
            AND ss.schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
            AND eo.attendance_end_date IS NOT NULL
            AND ss.schedule_date > eo.attendance_end_date
        `,
        [monthStart, monthStart],
      );

      const daysInMonth = getDaysInMonth(year, month);

      /*
       * Manual Calendar schedules (1 / 4) are authoritative.
       *
       * The Calendar writes these values into shift_schedules.
       * Generate must NEVER overwrite them with generated D/N/OFF.
       *
       * Because shift_schedules has a UNIQUE(employee_no, schedule_date)
       * key, we keep the existing row and simply skip it during generation.
       */
      const existingRows = await query<{
        employee_no: string;
        schedule_date: string;
        schedule_type: string | null;
      }[]>(
        `
          SELECT employee_no, schedule_date, schedule_type
          FROM shift_schedules
          WHERE schedule_date >= ?
            AND schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
        `,
        [monthStart, monthStart],
      );
      const existingByKey = new Map<string, string>(
        existingRows.map((row) => [
          `${row.employee_no}|${String(row.schedule_date).slice(0, 10)}`,
          String(row.schedule_type ?? ""),
        ]),
      );

      // Manual rows written by the Calendar / Edit Schedule portal (rotation_rule_id NULL):
      // 1, 4, D (Fixed on holiday), N and OFF are all kept on regenerate.
      const manualScheduleRows = await query<{
        employee_no: string;
        schedule_date: string;
        schedule_type: string;
      }[]>(
        `
          SELECT
            employee_no,
            schedule_date,
            schedule_type
          FROM shift_schedules
          WHERE schedule_date >= ?
            AND schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
            AND schedule_type IN ('D', 'N', '1', '4', 'OFF')
            AND rotation_rule_id IS NULL
        `,
        [monthStart, monthStart],
      );

      const manualScheduleMap = new Set<string>();

      for (const row of manualScheduleRows) {
        manualScheduleMap.add(
          `${row.employee_no}|${String(row.schedule_date).slice(0, 10)}`,
        );
      }

      for (const employee of employees) {
        const values = valuesByEmployee[employee.employee_no] ?? [];
        const joinDate = toDateOnly(employee.join_date);
        const endDate = toDateOnly(employee.attendance_end_date);

        for (let day = 1; day <= daysInMonth; day += 1) {
          const scheduleDate = dateKey(year, month, day);
          const manualKey =
            `${employee.employee_no}|${scheduleDate}`;

          if (day < minWriteDay) {
            continue;
          }

          if (!isWithinAttendanceRange(scheduleDate, joinDate, endDate)) {
            continue;
          }

          /*
           * Do not overwrite Calendar-manual 1 / 4.
           */
          if (manualScheduleMap.has(manualKey)) {
            continue;
          }

          /*
           * Personal calendar override (OFF / 1 / 4) must survive every regenerate.
           */
          const personalOverride = personalOverrideByKey.get(manualKey);
          if (personalOverride) {
            const scheduleType = personalOverride;
            const shiftCode = scheduleType === "OFF" ? null : scheduleType;
            await execute(
              `
                INSERT INTO shift_schedules (
                  employee_no,
                  schedule_date,
                  shift_code,
                  schedule_type,
                  rotation_rule_id
                )
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                  shift_code = VALUES(shift_code),
                  schedule_type = VALUES(schedule_type),
                  rotation_rule_id = VALUES(rotation_rule_id),
                  updated_at = CURRENT_TIMESTAMP
              `,
              [
                employee.employee_no,
                scheduleDate,
                shiftCode,
                scheduleType,
                rule.id,
              ],
            );
            if ((existingByKey.get(manualKey) ?? "") !== scheduleType) {
              generatedDiffs.push({
                employeeNo: employee.employee_no,
                nameEn: employee.name_en ?? null,
                nameCn: employee.name_cn ?? null,
                date: scheduleDate,
                from: existingByKey.get(manualKey) || "-",
                to: scheduleType,
              });
            }
            continue;
          }

          const scheduleType = values[day - 1] ?? "OFF";
          const shiftCode: ShiftCode | null =
            scheduleType === "D"
              ? "D/S"
              : scheduleType === "N"
                ? "N/S"
                : null;

          await execute(
            `
              INSERT INTO shift_schedules (
                employee_no,
                schedule_date,
                shift_code,
                schedule_type,
                rotation_rule_id
              )
              VALUES (?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE
                shift_code = VALUES(shift_code),
                schedule_type = VALUES(schedule_type),
                rotation_rule_id = VALUES(rotation_rule_id),
                updated_at = CURRENT_TIMESTAMP
            `,
            [
              employee.employee_no,
              scheduleDate,
              shiftCode,
              scheduleType,
              rule.id,
            ],
          );

          if ((existingByKey.get(manualKey) ?? "") !== scheduleType) {
            generatedDiffs.push({
              employeeNo: employee.employee_no,
              nameEn: employee.name_en ?? null,
              nameCn: employee.name_cn ?? null,
              date: scheduleDate,
              from: existingByKey.get(manualKey) || "-",
              to: scheduleType,
            });
          }
        }
      }

      for (const change of changes) {
        await execute(
          `
            INSERT INTO shift_schedule_changes (
              employee_no,
              change_date,
              from_shift,
              to_shift,
              off_date,
              rotation_rule_id
            )
            VALUES (?, ?, ?, ?, ?, ?)
          `,
          [
            change.employee_no,
            change.change_date,
            change.from_shift,
            change.to_shift,
            change.off_date,
            change.rotation_rule_id,
          ],
        );
      }
    });

    await recordOrganization(shiftRosterEvent(year, month));

    return NextResponse.json({
      success: true,
      year,
      month,
      scheduleCount: employees.length * getDaysInMonth(year, month),
      changeCount: changes.length,
      generatedDiffCount: generatedDiffs.length,
      generatedDiffs,
      fairness: fairnessByEmployee,
      fairnessSummary: {
        rule: "D and OFF count as DAY; N counts as NIGHT",
        maxAbsoluteDifference,
        isCumulativelyBalanced,
        selectedRotationDates: rotationSummary.waveAnchors,
        monthlyShiftCounts,
        monthlyShiftRule: 'Each employee may have at most 16 D shifts and 16 N shifts in one generated month.',
        totalAbsoluteDifference: rotationSummary.totalAbsoluteDifference,
      },
      message: `Schedule generated successfully. Change Shift uses fixed calendar windows and each employee is limited to at most 16 D shifts and 16 N shifts per generated month. Existing schedule rows were updated without creating duplicate records.`,
    });
  } catch (error) {
    console.error("POST shift schedule generate failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to generate schedule.",
      },
      { status: 500 },
    );
  }
}
