"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { MonthNav, fieldClass, secondaryButton } from "@/components/organization/shift/ShiftUi";
import { useToast } from "@/components/ui/ToastProvider";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { handleGuestForbiddenResponse } from "@/lib/apiClient";
import { useLang } from "@/lib/i18n";
import { organizationLanguageValue } from "@/lib/organization/copy";
import type { OrganizationLanguage } from "@/lib/organization/copy";
import {
  calculateMonthlyTotalHours,
  MONTHLY_STANDARD_HOURS,
  monthlyWorkHours,
} from "@/lib/organization/monthlyHours";
import { buildPublicHolidayMap, type PublicHolidayRow } from "@/lib/organization/publicHolidays";


type RawScheduleType =
  | "D"
  | "N"
  | "D/S"
  | "N/S"
  | "1"
  | "4"
  | "OFF"
  | null;

type AttendanceValue =
  | "10.5"
  | "8"
  | "4"
  | "OFF"
  | "AL"
  | "MC"
  | "UPL"
  | "A"
  | "";

type OrganizationEmployee = {
  id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  division_name_en: string | null;
  division_name_cn: string | null;
  employment_status: string | null;
  include_in_attendance?: boolean | number | string | null;
};

type ScheduleApiRow = {
  id: number;
  employee_no: string;
  schedule_date: string;
  schedule_type: RawScheduleType;
};

type AttendanceDailyValue =
  | "10.5"
  | "8"
  | "4"
  | "OFF"
  | "AL"
  | "MC"
  | "UPL"
  | "A"
  | "";

type AttendanceDailyApiRow = {
  id: number;
  employee_no: string;
  attendance_date: string;
  attendance_value: Exclude<AttendanceDailyValue, "">;
  planned_hours: number | string;
  permission_hours?: number | string;
  offday_regular_hours?: number | string;
  overtime_hours?: number | string;
  source: "SHIFT" | "LEAVE";
  leave_request_id: number | null;
  created_at: string;
  updated_at: string;
};

type AttendanceRow = {
  employee: OrganizationEmployee;
  department: string;
  values: AttendanceDailyValue[];
  /** Monthly total after the 173-hour rule (Opsi A). */
  totalHours: number;
  /** Raw work hours of the month (normal + holiday, OT included). */
  workHours: number;
  normalWorkHours: number;
  holidayWorkHours: number;
  regularHours: number;
  overtimeHours: number;
  uplHours: number;
  al: number;
  mc: number;
  upl: number;
  absent: number;
  off: number;
  x1: number;
  over9: number;
  dayShift: number;
  nightShift: number;
};

const API_EMPLOYEES = "/api/organization/employees?limit=100";
const API_HOLIDAYS = "/api/organization/shift-management/holidays";
const API_SCHEDULES = "/api/organization/shift-management/schedules";
const API_ATTENDANCE_DAILY = "/api/organization/attendance/daily";
const API_ATTENDANCE_SYNC = "/api/organization/attendance/daily/sync";

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(
  year: number,
  monthIndex: number,
  day: number,
) {
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

function weekdayLabel(
  year: number,
  monthIndex: number,
  day: number,
  language: OrganizationLanguage,
) {
  return new Date(year, monthIndex, day).toLocaleDateString(
    organizationLanguageValue(language, "en-US", "zh-CN"),
    {
      weekday: "short",
    },
  );
}

function daysInMonth(
  year: number,
  monthIndex: number,
) {
  return new Date(
    year,
    monthIndex + 1,
    0,
  ).getDate();
}

function startOfDay(value: Date) {
  const result = new Date(value);
  result.setHours(0, 0, 0, 0);
  return result;
}

function normalizeSchedule(
  value: RawScheduleType | undefined,
): Exclude<RawScheduleType, null> | null {
  if (!value) return null;

  if (value === "D/S") return "D/S";
  if (value === "N/S") return "N/S";
  if (value === "D") return "D";
  if (value === "N") return "N";

  if (
    value === "1" ||
    value === "4" ||
    value === "OFF"
  ) {
    return value;
  }

  return null;
}

const CELL_BASE =
  "h-11 min-w-[52px] border-b border-r border-border px-1 text-center align-middle text-xs font-bold";

const CELL_TONE: Record<Exclude<AttendanceValue, "">, string> = {
  "10.5":
    "bg-[#ecfeff] text-[#0f172a] [[data-theme=dark]_&]:bg-[rgba(6,182,212,0.10)] [[data-theme=dark]_&]:text-[#e8eef8]",
  "8":
    "bg-[#ecfdf5] text-[#0f172a] [[data-theme=dark]_&]:bg-[rgba(16,185,129,0.15)] [[data-theme=dark]_&]:text-[#6ee7b7]",
  "4":
    "bg-[#fef3c7] text-[#0f172a] [[data-theme=dark]_&]:bg-[rgba(245,158,11,0.15)] [[data-theme=dark]_&]:text-[#fcd34d]",
  OFF:
    "bg-[#ffe4e6] text-[#9f1239] [[data-theme=dark]_&]:bg-[rgba(244,63,94,0.16)] [[data-theme=dark]_&]:text-[#fda4af]",
  AL:
    "bg-[#e0f2fe] text-[#075985] [[data-theme=dark]_&]:bg-[rgba(14,165,233,0.15)] [[data-theme=dark]_&]:text-[#7dd3fc]",
  MC:
    "bg-[#fdf2f8] text-[#9d174d] [[data-theme=dark]_&]:bg-[rgba(244,114,182,0.14)] [[data-theme=dark]_&]:text-[#f9a8d4]",
  UPL:
    "bg-[#ede9fe] text-[#5b21b6] [[data-theme=dark]_&]:bg-[rgba(139,92,246,0.20)] [[data-theme=dark]_&]:text-[#c4b5fd]",
  A:
    "bg-[#fee2e2] text-[#b91c1c] [[data-theme=dark]_&]:bg-[rgba(239,68,68,0.16)] [[data-theme=dark]_&]:text-[#f87171]",
};

const LEGEND_BORDER: Record<Exclude<AttendanceValue, "">, string> = {
  "10.5": "border-[#a5f3fc] [[data-theme=dark]_&]:border-[rgba(6,182,212,0.30)]",
  "8": "border-[#a7f3d0] [[data-theme=dark]_&]:border-[rgba(52,211,153,0.35)]",
  "4": "border-[#fcd34d] [[data-theme=dark]_&]:border-[rgba(251,191,36,0.40)]",
  OFF: "border-[#fecdd3] [[data-theme=dark]_&]:border-[rgba(251,113,133,0.40)]",
  AL: "border-[#7dd3fc] [[data-theme=dark]_&]:border-[rgba(56,189,248,0.40)]",
  MC: "border-[#fbcfe8] [[data-theme=dark]_&]:border-[rgba(249,168,212,0.40)]",
  UPL: "border-[#c4b5fd] [[data-theme=dark]_&]:border-[rgba(167,139,250,0.45)]",
  A: "border-[#f87171] [[data-theme=dark]_&]:border-[rgba(248,113,113,0.50)]",
};

function cellClass(value: AttendanceValue) {
  if (!value) {
    return `${CELL_BASE} bg-surface text-text-dim`;
  }

  return `${CELL_BASE} ${CELL_TONE[value]}`;
}

function LegendItem({
  label,
  value,
}: {
  label: string;
  value: Exclude<AttendanceValue, "">;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-text-muted">
      <span
        className={`inline-flex h-6 min-w-9 items-center justify-center rounded-md border px-1.5 text-[11px] font-bold ${CELL_TONE[value]} ${LEGEND_BORDER[value]}`}
      >
        {value}
      </span>
      {label}
    </span>
  );
}

export default function DailyAttendancePage() {
  const { t, lang } = useLang();
  const dailyAttendance = t.dailyAttendance;
  const { canSyncOrganizationAttendance } = useRoleAccess();
  const { success: toastSuccess, error: toastError } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const language: OrganizationLanguage = lang === "cn" ? "cn" : "en";

  const [selectedDate, setSelectedDate] = useState(
    () => new Date(),
  );

  const tableScrollRef =
    useRef<HTMLDivElement | null>(null);

  const [employees, setEmployees] = useState<
    OrganizationEmployee[]
  >([]);

  const [schedules, setSchedules] = useState<
    ScheduleApiRow[]
  >([]);

  const [attendanceDaily, setAttendanceDaily] =
    useState<AttendanceDailyApiRow[]>([]);

  const [department, setDepartment] =
    useState("all");

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const year = selectedDate.getFullYear();
  const monthIndex = selectedDate.getMonth();
  const totalDays = daysInMonth(
    year,
    monthIndex,
  );

  /*
   * ------------------------------------------------------
   * CURRENT DATE
   * ------------------------------------------------------
   *
   * Dibuat satu kali per render supaya tidak membuat
   * new Date() berulang-ulang ketika render table.
   */
  const today = useMemo(
    () => startOfDay(new Date()),
    [],
  );

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDay = today.getDate();

  /*
   * ------------------------------------------------------
   * DAY KEYS
   * ------------------------------------------------------
   *
   * Sebelumnya dateKey() dibuat berkali-kali
   * untuk setiap employee x setiap hari.
   *
   * Sekarang dibuat sekali.
   */
  const dayKeys = useMemo(() => {
    return Array.from(
      { length: totalDays },
      (_, index) =>
        dateKey(
          year,
          monthIndex,
          index + 1,
        ),
    );
  }, [
    year,
    monthIndex,
    totalDays,
  ]);

  /*
   * National holidays of the selected month (libur nasional).
   * Used for red headers, red work-hour font and the x2 holiday rule.
   */
  const [holidayMap, setHolidayMap] = useState<
    ReturnType<typeof buildPublicHolidayMap>
  >(() => new Map());

  useEffect(() => {
    let cancelled = false;

    async function loadHolidays() {
      try {
        const response = await fetch(
          `${API_HOLIDAYS}?year=${year}&month=${monthIndex + 1}`,
          { cache: "no-store" },
        );
        const payload = (await response.json()) as {
          success?: boolean;
          data?: PublicHolidayRow[];
        };
        if (cancelled) return;
        setHolidayMap(
          response.ok && payload.success !== false
            ? buildPublicHolidayMap(payload.data ?? [])
            : new Map(),
        );
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load public holidays", error);
          setHolidayMap(new Map());
        }
      }
    }

    void loadHolidays();

    return () => {
      cancelled = true;
    };
  }, [year, monthIndex]);

  /*
   * Reset scroll ketika pindah bulan.
   */
  useEffect(() => {
    tableScrollRef.current?.scrollTo({
      left: 0,
      behavior: "auto",
    });
  }, [year, monthIndex]);

  /*
   * ------------------------------------------------------
   * LOAD DATA
   * ------------------------------------------------------
   *
   * PERUBAHAN UTAMA:
   *
   * Sebelumnya:
   *
   *   sync -> wait -> load employee/schedule/attendance
   *
   * Sekarang:
   *
   *   employee/schedule/attendance
   *              ↓
   *         tampilkan tabel
   *              ↓
   *   server scheduler syncs independently at day rollover
   *              ↓
   *   opening this page only loads the synchronized data
   *
   * Jadi halaman tidak menunggu sync.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError(null);

      try {
        /*
         * --------------------------------------------------
         * LOAD DATA UTAMA SECARA PARALEL
         * --------------------------------------------------
         */
        const [
          employeesResponse,
          schedulesResponse,
          attendanceResponse,
        ] = await Promise.all([
          fetch(API_EMPLOYEES, {
            cache: "no-store",
          }),

          fetch(
            `${API_SCHEDULES}?year=${year}&month=${
              monthIndex + 1
            }`,
            {
              cache: "no-store",
            },
          ),

          fetch(
            `${API_ATTENDANCE_DAILY}?year=${year}&month=${
              monthIndex + 1
            }`,
            {
              cache: "no-store",
            },
          ),
        ]);

        if (!employeesResponse.ok) {
          throw new Error(
            `Employee API failed: ${employeesResponse.status}`,
          );
        }

        if (!schedulesResponse.ok) {
          throw new Error(
            `Schedule API failed: ${schedulesResponse.status}`,
          );
        }

        if (!attendanceResponse.ok) {
          throw new Error(
            `Daily attendance API failed: ${attendanceResponse.status}`,
          );
        }

        /*
         * --------------------------------------------------
         * PARSE JSON SECARA PARALEL
         * --------------------------------------------------
         */
        const [
          employeePayload,
          schedulePayload,
          attendancePayload,
        ] = await Promise.all([
          employeesResponse.json() as Promise<{
            data?: OrganizationEmployee[];
          }>,

          schedulesResponse.json() as Promise<{
            data?: ScheduleApiRow[];
          }>,

          attendanceResponse.json() as Promise<{
            data?: AttendanceDailyApiRow[];
          }>,
        ]);

        if (cancelled) {
          return;
        }

        /*
         * --------------------------------------------------
         * TAMPILKAN DATA SECEPATNYA
         * --------------------------------------------------
         */
        const monthEmployeeNos = new Set<string>();
        for (const row of attendancePayload.data ?? []) {
          if (row.employee_no) monthEmployeeNos.add(row.employee_no);
        }

        setEmployees(
          (employeePayload.data ?? []).filter((employee) => {
            if (!employee.employee_no || employee.employee_no === "SUPERADMIN") {
              return false;
            }
            const isActiveIncluded =
              employee.employment_status === "Active" &&
              (employee.include_in_attendance === undefined ||
                employee.include_in_attendance === null ||
                employee.include_in_attendance === true ||
                employee.include_in_attendance === 1 ||
                employee.include_in_attendance === "1");
            return isActiveIncluded || monthEmployeeNos.has(employee.employee_no);
          }),
        );

        setSchedules(
          schedulePayload.data ?? [],
        );

        setAttendanceDaily(
          attendancePayload.data ?? [],
        );

        setLoading(false);

      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : dailyAttendance.loadError,
          );

          setLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [
    year,
    monthIndex,
    language,
    dailyAttendance.loadError,
    reloadKey,
  ]);

  async function runAttendanceSync() {
    if (syncing) return;
    setSyncing(true);
    const failed = organizationLanguageValue(language, "Attendance sync failed.", "考勤同步失败。");

    try {
      const response = await fetch(API_ATTENDANCE_SYNC, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ year, month: monthIndex + 1 }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        if (handleGuestForbiddenResponse(response.status, payload, "POST")) return;
        throw new Error(payload.error || `${failed} (${response.status})`);
      }

      setReloadKey((key) => key + 1);
      toastSuccess(organizationLanguageValue(language, "Attendance synced.", "考勤已同步。"));
    } catch (err) {
      toastError(err instanceof Error ? err.message : failed);
    } finally {
      setSyncing(false);
    }
  }

  /*
   * ------------------------------------------------------
   * SCHEDULE MAP
   * ------------------------------------------------------
   */
  const scheduleMap = useMemo(() => {
    const map =
      new Map<string, RawScheduleType>();

    for (const row of schedules) {
      map.set(
        `${row.employee_no}|${String(
          row.schedule_date,
        ).slice(0, 10)}`,
        row.schedule_type,
      );
    }

    return map;
  }, [schedules]);

  /*
   * ------------------------------------------------------
   * ATTENDANCE MAP
   * ------------------------------------------------------
   */
  const attendanceDailyMap = useMemo(() => {
    const map =
      new Map<string, AttendanceDailyApiRow>();

    for (const row of attendanceDaily) {
      const key =
        `${row.employee_no}|${String(
          row.attendance_date,
        ).slice(0, 10)}`;

      map.set(key, row);
    }

    return map;
  }, [attendanceDaily]);

  /*
   * ------------------------------------------------------
   * DEPARTMENTS
   * ------------------------------------------------------
   */
  const departments = useMemo(() => {
    return Array.from(
      new Set(
        employees
          .map((employee) =>
            organizationLanguageValue(language, employee.division_name_en ||
                employee.division_name_cn, employee.division_name_cn ||
                employee.division_name_en),
          )
          .filter(Boolean),
      ),
    ).sort() as string[];
  }, [employees, language]);

  /*
   * ------------------------------------------------------
   * ROWS
   * ------------------------------------------------------
   *
   * Logika tetap sama:
   *
   * - attendance_daily = source utama
   * - missing = blank
   * - total hours dari planned_hours
   * - shift tetap dibaca dari schedule
   * - filter department
   * - search employee
   */
  const rows = useMemo<AttendanceRow[]>(() => {
    const query =
      search.trim().toLowerCase();

    return employees
      .map((employee) => {
        const employeeDepartment =
          (organizationLanguageValue(language, employee.division_name_en ||
              employee.division_name_cn, employee.division_name_cn ||
              employee.division_name_en)) || "—";

        /*
         * -----------------------------------------------
         * ATTENDANCE VALUES
         * -----------------------------------------------
         */
        const values =
          dayKeys.map((dayKey) => {
            const daily =
              attendanceDailyMap.get(
                `${employee.employee_no}|${dayKey}`,
              );

            if (!daily) {
              return "";
            }

            return daily.attendance_value;
          });

        /*
         * -----------------------------------------------
         * TOTAL HOURS
         * -----------------------------------------------
         */
        const hoursBreakdown = dayKeys.reduce(
          (result, dayKey) => {
            const daily =
              attendanceDailyMap.get(
                `${employee.employee_no}|${dayKey}`,
              );

            if (!daily) {
              return result;
            }

            const uplHours = Number(daily.permission_hours) || 0;
            const plannedHours = Number(daily.planned_hours) || 0;
            const offdayHours = Number(daily.offday_regular_hours) || 0;
            const overtimeHours = Number(daily.overtime_hours) || 0;

            result.regularHours += plannedHours + offdayHours + uplHours;
            result.overtimeHours += overtimeHours;
            result.uplHours += uplHours;

            // Raw work hours of the day (OT included). Split holiday vs normal.
            const dayWorkHours = plannedHours + offdayHours + overtimeHours;
            if (holidayMap.has(dayKey)) {
              result.holidayWorkHours += dayWorkHours;
            } else {
              result.normalWorkHours += dayWorkHours;
            }
            return result;
          },
          {
            regularHours: 0,
            overtimeHours: 0,
            uplHours: 0,
            normalWorkHours: 0,
            holidayWorkHours: 0,
          },
        );
        // Work Hours = raw total of the month. Total Hours = monthly 173 rule (Opsi A).
        const workHours = monthlyWorkHours({
          normalWorkHours: hoursBreakdown.normalWorkHours,
          holidayWorkHours: hoursBreakdown.holidayWorkHours,
        });
        const totalHours = calculateMonthlyTotalHours({
          normalWorkHours: hoursBreakdown.normalWorkHours,
          holidayWorkHours: hoursBreakdown.holidayWorkHours,
        });

        /*
         * -----------------------------------------------
         * SHIFT
         *
         * Tetap sama seperti logic sebelumnya:
         * D/D-S diprioritaskan,
         * kemudian N/N-S.
         * -----------------------------------------------
         */
        let hasDayShift = false;
        let hasNightShift = false;

        for (const dayKey of dayKeys) {
          const normalized =
            normalizeSchedule(
              scheduleMap.get(
                `${employee.employee_no}|${dayKey}`,
              ),
            );

          if (
            normalized === "D" ||
            normalized === "D/S"
          ) {
            hasDayShift = true;
            break;
          }

          if (
            normalized === "N" ||
            normalized === "N/S"
          ) {
            hasNightShift = true;
          }
        }

        const rowShift = hasDayShift
          ? "D"
          : hasNightShift
            ? "N"
            : "";

        /*
         * -----------------------------------------------
         * COUNTS
         * -----------------------------------------------
         */
        let al = 0;
        let mc = 0;
        let upl = 0;
        let absent = 0;
        let off = 0;
        let x1 = 0;
        let over9 = 0;
        let tenPointFive = 0;

        for (const value of values) {
          if (value === "AL") {
            al++;
          }

          if (value === "MC") {
            mc++;
          }

          if (value === "UPL") {
            upl++;
          }

          if (value === "A") {
            absent++;
          }

          if (value === "OFF") {
            off++;
          }

          if (value === "8") {
            x1++;
          }

          if (value === "10.5") {
            tenPointFive++;
            over9++;
          }
        }

        return {
          employee,
          department: employeeDepartment,
          values,
          totalHours,
          workHours,
          ...hoursBreakdown,
          al,
          mc,
          upl,
          absent,
          off,
          x1,
          over9,
          dayShift:
            rowShift === "D"
              ? tenPointFive
              : 0,
          nightShift:
            rowShift === "N"
              ? tenPointFive
              : 0,
        };
      })
      .filter((row) => {
        /*
         * -----------------------------------------------
         * DEPARTMENT FILTER
         * -----------------------------------------------
         */
        const matchesDepartment =
          department === "all" ||
          row.department === department;

        /*
         * -----------------------------------------------
         * SEARCH FILTER
         * -----------------------------------------------
         */
        const haystack =
          `${row.employee.employee_no} ${
            row.employee.name_en ?? ""
          } ${
            row.employee.name_cn ?? ""
          } ${row.department}`.toLowerCase();

        const matchesSearch =
          !query ||
          haystack.includes(query);

        return (
          matchesDepartment &&
          matchesSearch
        );
      });
  }, [
    employees,
    scheduleMap,
    attendanceDailyMap,
    dayKeys,
    department,
    search,
    language,
    holidayMap,
  ]);

  /*
   * ------------------------------------------------------
   * MONTH LABEL
   * ------------------------------------------------------
   */
  const monthLabel =
    selectedDate.toLocaleDateString(
      organizationLanguageValue(language, "en-US", "zh-CN"),
      {
        month: "long",
        year: "numeric",
      },
    );

  /*
   * ------------------------------------------------------
   * SUMMARY
   * ------------------------------------------------------
   */
  const summary = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.employees += 1;
        acc.regularHours += row.regularHours;
        acc.overtimeHours += row.overtimeHours;
        acc.uplHours += row.uplHours;
        acc.hours += row.totalHours;
        acc.off += row.off;

        return acc;
      },
      {
        employees: 0,
        hours: 0,
        regularHours: 0,
        overtimeHours: 0,
        uplHours: 0,
        off: 0,
      },
    );
  }, [rows]);

  /*
   * ------------------------------------------------------
   * EMPLOYEE NAME
   * ------------------------------------------------------
   */
  const employeeName = (
    employee: OrganizationEmployee,
  ) =>
    organizationLanguageValue(language, employee.name_en ||
        employee.name_cn ||
        employee.employee_no, employee.name_cn ||
        employee.name_en ||
        employee.employee_no);

  return (
    <OrganizationGate allow={(access) => access.canViewOrganizationAttendance}>
    <AppShell
      title={
        dailyAttendance.title
      }
    >
      <div className="min-h-full space-y-4 p-5 md:p-6 xl:p-8">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text">
              {dailyAttendance.title}
            </h1>

            <p className="mt-1 text-xs text-text-muted">
              {dailyAttendance.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MonthNav
              label={monthLabel}
              language={language}
              thisMonthVariant="secondary"
              onPrev={() =>
                setSelectedDate(
                  new Date(
                    year,
                    monthIndex - 1,
                    1,
                  ),
                )
              }
              onNext={() =>
                setSelectedDate(
                  new Date(
                    year,
                    monthIndex + 1,
                    1,
                  ),
                )
              }
              onToday={() => setSelectedDate(new Date())}
            />

            {canSyncOrganizationAttendance && (
              <button
                type="button"
                onClick={() => void runAttendanceSync()}
                disabled={syncing || loading}
                className={secondaryButton}
              >
                <RefreshCw size={14} className={syncing ? "animate-spin" : undefined} aria-hidden="true" />
                {syncing
                  ? organizationLanguageValue(language, "Syncing...", "同步中...")
                  : organizationLanguageValue(language, "Sync attendance", "同步考勤")}
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <p className="text-[11px] font-semibold text-text-dim">
              {dailyAttendance.summary.employees}
            </p>
            <p className="mt-1 text-[22px] font-bold text-text">
              {summary.employees}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <p className="text-[11px] font-semibold text-text-dim">
              {dailyAttendance.summary.plannedHours}
            </p>
            <p className="mt-1 text-[22px] font-bold text-accent">
              {summary.hours.toFixed(1)}
            </p>
            <p className="mt-0.5 text-[11px] text-text-dim">
              {summary.regularHours.toFixed(1)} + {summary.overtimeHours.toFixed(1)} − {summary.uplHours.toFixed(1)} UPL
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <p className="text-[11px] font-semibold text-text-dim">
              {dailyAttendance.summary.off}
            </p>
            <p className="mt-1 text-[22px] font-bold text-text">
              {summary.off}
            </p>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-surface-hover p-4">
            <input
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value,
                )
              }
              placeholder={
                dailyAttendance.filters.searchPlaceholder
              }
              aria-label={dailyAttendance.filters.searchEmployee}
              className={`${fieldClass} w-60`}
            />

            <select
              value={department}
              onChange={(event) =>
                setDepartment(
                  event.target.value,
                )
              }
              aria-label={dailyAttendance.filters.department}
              className={`${fieldClass} min-w-52 cursor-pointer`}
            >
              <option value="all">
                {dailyAttendance.filters.allDepartments}
              </option>

              {departments.map(
                (item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ),
              )}
            </select>

            {search.trim() || department !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDepartment("all");
                }}
                className={secondaryButton}
              >
                {dailyAttendance.filters.reset}
              </button>
            ) : null}
          </div>

          {/* ERROR */}
          {error && (
            <div className="m-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 [[data-theme=dark]_&]:text-rose-200">
              {error}
            </div>
          )}

          {/* TABLE */}
          <div
            ref={tableScrollRef}
            className="overflow-x-auto overscroll-x-contain"
          >
            <table className="w-max min-w-full border-collapse">
              <thead>
                <tr className="bg-surface-hover">
                  <th className="sticky left-0 z-20 min-w-[220px] border-b border-border bg-surface-hover px-3.5 py-2.5 text-left text-[11px] font-bold text-text-muted">
                    {dailyAttendance.table.employee}
                  </th>

                  {Array.from(
                    {
                      length: totalDays,
                    },
                    (_, index) => {
                      const day =
                        index + 1;

                      const dayDate =
                        new Date(
                          year,
                          monthIndex,
                          day,
                        );

                      const weekday =
                        dayDate.getDay();

                      const holiday = holidayMap.get(dateKey(year, monthIndex, day));

                      const isToday =
                        todayYear === year &&
                        todayMonth ===
                          monthIndex &&
                        todayDay === day;

                      return (
                        <th
                          key={day}
                          title={
                            holiday
                              ? organizationLanguageValue(language, holiday.nameEn, holiday.nameCn)
                              : undefined
                          }
                          className={`min-w-[52px] border-b border-l border-border px-1 py-2 text-center ${
                            isToday
                            ? "bg-[#a5f3fc] text-[#0f172a] [[data-theme=dark]_&]:bg-[rgba(34,211,238,0.28)] [[data-theme=dark]_&]:text-white"
                            : holiday || weekday === 0
                              ? "bg-[#ef4444] text-white"
                                : "bg-surface-hover text-text"
                        }`}
                        >
                          <div className="text-[11px] font-bold leading-none">
                            {pad(day)}
                          </div>

                          <div className="mt-0.5 text-[10px] font-semibold opacity-85">
                            {weekdayLabel(
                              year,
                              monthIndex,
                              day,
                              language,
                            )}
                          </div>
                        </th>
                      );
                    },
                  )}

                  <th className="min-w-[78px] border-b border-l border-border bg-surface-hover px-2 py-2 text-center text-[11px] font-bold text-text">
                    {language === "cn" ? "工作小时" : "Work Hours"}
                  </th>

                  <th className="min-w-[78px] border-b border-l border-border bg-surface-hover px-2 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.totalHours}
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    X 1
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    &gt;9
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.annualLeave}
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.sickLeave}
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.permission}
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.absent}
                  </th>

                  <th className="min-w-[48px] border-b border-l border-border bg-surface-hover px-1 py-2 text-center text-[11px] font-bold text-text">
                    {dailyAttendance.table.off}
                  </th> 
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={
                        totalDays + 10
                      }
                      className="px-6 py-16 text-center text-xs font-semibold text-text-muted"
                    >
                      {dailyAttendance.table.loading}
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={
                        totalDays + 10
                      }
                      className="px-6 py-16 text-center text-xs font-semibold text-text-muted"
                    >
                      {dailyAttendance.table.empty}
                    </td>
                  </tr>
                ) : (
                  rows.map(
                    (
                      row,
                    ) => (
                      <tr
                        key={
                          row.employee
                            .employee_no
                        }
                        className="group"
                      >
                        <td className="sticky left-0 z-20 min-w-[220px] border-b border-border-subtle bg-surface px-3.5 py-2 group-hover:bg-surface-hover">
                          <div className="min-w-[190px]">
                            <p className="truncate text-[13px] font-bold text-text">
                              {employeeName(
                                row.employee,
                              )}
                            </p>

                            <p className="mt-0.5 truncate text-[11px] text-text-dim">
                              {row.employee.employee_no} · {row.department}
                            </p>
                          </div>
                        </td>

                        {row.values.map(
                          (
                            value,
                            index,
                          ) => {
                            const day =
                              index +
                              1;
                            const overtimeHours = Number(
                              attendanceDailyMap.get(
                                `${row.employee.employee_no}|${dateKey(year, monthIndex, day)}`,
                              )?.overtime_hours ?? 0,
                            );
                            const offdayRegularHours = Number(
                              attendanceDailyMap.get(
                                `${row.employee.employee_no}|${dateKey(year, monthIndex, day)}`,
                              )?.offday_regular_hours ?? 0,
                            );
                            const isHolidayDay = holidayMap.has(dateKey(year, monthIndex, day));
                            const holidayTextClass = isHolidayDay
                              ? "text-red-600 [[data-theme=dark]_&]:text-red-400"
                              : "";
                            const workedOnOffDayHours = offdayRegularHours + overtimeHours;
                            const displayOffDayWork = value === "OFF" && workedOnOffDayHours > 0;
                            const dailyRecord = attendanceDailyMap.get(
                              `${row.employee.employee_no}|${dateKey(year, monthIndex, day)}`,
                            );
                            const extraHoursToDisplay = displayOffDayWork
                              ? workedOnOffDayHours
                              : overtimeHours;
                            const showCalculatedHours =
                              (displayOffDayWork || (value !== "OFF" && overtimeHours > 0)) &&
                              extraHoursToDisplay > 0;
                            const showRemainingLeaveHours =
                              value === "UPL" && !!dailyRecord;
                            const permissionHoursDeducted =
                              value === "UPL" ? Number(dailyRecord?.permission_hours) || 0 : 0;

                            return (
                              <td
                                key={
                                  day
                                }
                                className={cellClass(value)}
                                title={`${day} ${monthLabel}: ${
                                  value ||
                                  "—"
                                }`}
                              >
                               <div className={holidayTextClass || undefined}>
                                 {value === "OFF"
                                  ? dailyAttendance.table.off
                                  : value || "—"}
                               </div>
                               {showCalculatedHours ? (
                                 <div className={`mt-0.5 text-[10px] font-semibold ${holidayTextClass || "text-text-muted"}`}>
                                   + {extraHoursToDisplay.toFixed(1)}h
                                 </div>
                               ) : null}
                               {showRemainingLeaveHours ? (
                                 <div className={`mt-0.5 text-[10px] font-semibold ${holidayTextClass || "text-text-muted"}`}>
                                   − {permissionHoursDeducted.toFixed(1)}h
                                 </div>
                               ) : null}
                              </td>
                            );
                          },
                        )}

                        <td className="min-w-[78px] border-b border-l border-border-subtle bg-surface-hover px-2 text-center text-[13px] font-bold text-text">
                          {row.workHours.toFixed(1)}
                          <div className="mt-0.5 text-[10px] font-semibold text-text-dim">
                            {row.normalWorkHours.toFixed(1)}
                            {row.holidayWorkHours > 0 && (
                              <span className="font-bold text-red-600 [[data-theme=dark]_&]:text-red-400">
                                {" "}+ {row.holidayWorkHours.toFixed(1)} {language === "cn" ? "libur" : "holiday"}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="min-w-[78px] border-b border-l border-border-subtle bg-surface-hover px-2 text-center text-[13px] font-bold text-text">
                          {row.totalHours.toFixed(
                            1,
                          )}
                          <div className="mt-0.5 text-[10px] font-semibold text-text-dim">
                            {row.workHours > MONTHLY_STANDARD_HOURS
                              ? (language === "cn" ? "超过173: 1.5x / libur 2x" : "Over 173: 1.5x / holiday 2x")
                              : (language === "cn" ? "173 以内: 1x" : "Within 173: 1x")}
                          </div>
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.x1}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.over9}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.al}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.mc}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.upl}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.absent}
                        </td>

                        <td className="min-w-[48px] border-b border-l border-border-subtle bg-surface-hover px-1 text-center text-xs font-bold text-text">
                          {row.off}
                        </td>
                      </tr>
                    ),
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* FOOTER NOTE */}
          <div className="border-t border-border-subtle bg-surface-hover px-5 py-3 text-[10px] font-medium text-text-muted">
            {dailyAttendance.footerNote}
          </div>
        </Card>

        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <LegendItem value="10.5" label={dailyAttendance.legend.dayNight} />
          <LegendItem value="8" label={dailyAttendance.legend.shift1} />
          <LegendItem value="4" label={dailyAttendance.legend.shift4} />
          <LegendItem value="OFF" label={dailyAttendance.legend.rest} />
          <LegendItem value="AL" label={dailyAttendance.legend.annualLeave} />
          <LegendItem value="MC" label={dailyAttendance.legend.sickLeave} />
          <LegendItem value="UPL" label={dailyAttendance.legend.permission} />
        </div>
      </div>
    </AppShell>
    </OrganizationGate>
  );
}

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-border bg-surface ${className}`}
    >
      {children}
    </div>
  );
}
