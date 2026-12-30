"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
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

function cellClass(value: AttendanceValue) {
  const base =
    "h-10 min-w-[58px] border-r border-b px-2 text-center align-middle text-[10px] font-extrabold transition-all";

  if (value === "10.5") {
    return `${base} border-cyan-200 bg-cyan-50 hover:bg-cyan-100 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/15`;
  }

  if (value === "8") {
    return `${base} border-emerald-200 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15`;
  }

  if (value === "4") {
    return `${base} border-amber-300 bg-amber-100 hover:bg-amber-200 dark:border-amber-500/35 dark:bg-amber-500/10 dark:hover:bg-amber-500/15`;
  }

  if (value === "OFF") {
    return `${base} border-rose-300 bg-rose-100 hover:bg-rose-200 dark:border-rose-500/40 dark:bg-rose-500/10 dark:hover:bg-rose-500/15`;
  }

  if (value === "AL") {
    return `${base} border-blue-200 bg-blue-50 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:hover:bg-blue-500/15`;
  }

  if (value === "MC") {
    return `${base} border-violet-200 bg-violet-50 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:hover:bg-violet-500/15`;
  }

  if (value === "UPL") {
    return `${base} border-indigo-200 bg-indigo-50 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/15`;
  }

  if (value === "A") {
    return `${base} border-red-300 bg-red-100 hover:bg-red-200 dark:border-red-500/40 dark:bg-red-500/10 dark:hover:bg-red-500/15`;
  }

  return `${base} border-border bg-surface hover:bg-surface-hover`;
}

function LegendItem({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[10px] font-extrabold text-text">
      <span
        className={`size-2 rounded-full ${tone}`}
      />
      <span>{value}</span>
      <span className="text-text-muted">
        {label}
      </span>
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

  const [shift, setShift] =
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
   * - filter shift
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
         * SHIFT FILTER
         * -----------------------------------------------
         */
        const matchesShift =
          shift === "all" ||
          row.values.some(
            (_, index) => {
              const normalized =
                normalizeSchedule(
                  scheduleMap.get(
                    `${row.employee.employee_no}|${
                      dayKeys[index]
                    }`,
                  ),
                );

              if (shift === "D") {
                return (
                  normalized === "D" ||
                  normalized === "D/S"
                );
              }

              if (shift === "N") {
                return (
                  normalized === "N" ||
                  normalized === "N/S"
                );
              }

              return normalized === shift;
            },
          );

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
          matchesShift &&
          matchesSearch
        );
      });
  }, [
    employees,
    scheduleMap,
    attendanceDailyMap,
    dayKeys,
    department,
    shift,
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
      <div className="min-h-full space-y-5 p-5 md:p-6 xl:p-8">
        {/* HEADER */}
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-500/5 text-lg font-bold text-cyan-300">
                ▦
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight text-text">
                  {dailyAttendance.title}
                </h1>

                <p className="mt-1 text-xs text-text-muted">
                  {dailyAttendance.description}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedDate(
                  new Date(
                    year,
                    monthIndex - 1,
                    1,
                  ),
                )
              }
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-sm font-bold text-text-muted shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-cyan-50 hover:text-cyan-700 hover:shadow-sm dark:hover:bg-cyan-500/10 dark:hover:text-cyan-300"
            >
              ←
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedDate(new Date())
              }
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-3 text-[10px] font-extrabold text-text-muted shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-cyan-50 hover:text-cyan-700 hover:shadow-sm dark:hover:bg-cyan-500/10 dark:hover:text-cyan-300"
            >
              {dailyAttendance.thisMonth}
            </button>

            <div className="inline-flex h-9 min-w-36 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500 px-4 text-[10px] font-extrabold text-white shadow-md shadow-cyan-500/20">
              {monthLabel}
            </div>

            <button
              type="button"
              onClick={() =>
                setSelectedDate(
                  new Date(
                    year,
                    monthIndex + 1,
                    1,
                  ),
                )
              }
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-sm font-bold text-text-muted shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-cyan-50 hover:text-cyan-700 hover:shadow-sm dark:hover:bg-cyan-500/10 dark:hover:text-cyan-300"
            >
              →
            </button>

            {canSyncOrganizationAttendance && (
              <button
                type="button"
                onClick={() => void runAttendanceSync()}
                disabled={syncing || loading}
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/40 bg-surface px-3 text-[10px] font-extrabold text-cyan-700 shadow-sm transition-all duration-200 hover:border-cyan-400/60 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-cyan-300 dark:hover:bg-cyan-500/10"
              >
                <RefreshCw size={13} className={syncing ? "animate-spin" : undefined} aria-hidden="true" />
                {syncing
                  ? organizationLanguageValue(language, "Syncing...", "同步中...")
                  : organizationLanguageValue(language, "Sync attendance", "同步考勤")}
              </button>
            )}
          </div>
        </div>

        {/* LEGEND */}
        <div className="flex flex-wrap gap-2.5">
          <LegendItem
            value="10.5"
            label={
              dailyAttendance.legend.dayNight
            }
            tone="bg-cyan-500"
          />

          <LegendItem
            value="8"
            label={
              dailyAttendance.legend.shift1
            }
            tone="bg-emerald-500"
          />

          <LegendItem
            value="4"
            label={
              dailyAttendance.legend.shift4
            }
            tone="bg-amber-500"
          />

          <LegendItem
            value="OFF"
            label={
              dailyAttendance.legend.rest
            }
            tone="bg-slate-500"
          />

          <LegendItem
            value="AL"
            label={
              dailyAttendance.legend.annualLeave
            }
            tone="bg-blue-500"
          />

          <LegendItem
            value="MC"
            label={
              dailyAttendance.legend.sickLeave
            }
            tone="bg-violet-500"
          />

          <LegendItem
            value="UPL"
            label={
              dailyAttendance.legend.permission
            }
            tone="bg-indigo-500"
          />
        </div>

        <Card className="overflow-hidden">
          {/* FILTERS */}
          <div className="border-b border-border-subtle bg-surface-hover p-4 md:p-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-text-dim">
                  {dailyAttendance.filters.searchEmployee}
                </label>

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
                  className="cursor-text rounded-md border border-border bg-surface px-3 py-2 text-xs text-text outline-none transition focus:border-cyan-400/50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-text-dim">
                  {dailyAttendance.filters.department}
                </label>

                <select
                  value={department}
                  onChange={(event) =>
                    setDepartment(
                      event.target.value,
                    )
                  }
                  className="cursor-pointer rounded-md border border-border bg-surface px-3 py-2 text-xs font-semibold text-text outline-none transition focus:border-cyan-400/50"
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
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-text-dim">
                  {dailyAttendance.filters.shift}
                </label>

                <select
                  value={shift}
                  onChange={(event) =>
                    setShift(
                      event.target.value,
                    )
                  }
                  className="cursor-pointer rounded-md border border-border bg-surface px-3 py-2 text-xs font-semibold text-text outline-none transition focus:border-cyan-400/50"
                >
                  <option value="all">
                    {dailyAttendance.filters.allShifts}
                  </option>

                  <option value="D">
                    {dailyAttendance.filters.dayShift}
                  </option>

                  <option value="N">
                    {dailyAttendance.filters.nightShift}
                  </option>

                  <option value="1">
                    {dailyAttendance.filters.shift1Hours}
                  </option>

                  <option value="4">
                    {dailyAttendance.filters.shift4Hours}
                  </option>

                  <option value="OFF">
                    OFF
                  </option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setDepartment("all");
                    setShift("all");
                  }}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs font-extrabold text-text shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-cyan-50 hover:text-cyan-700 hover:shadow-sm dark:hover:bg-cyan-500/10 dark:hover:text-cyan-300"
                >
                  {dailyAttendance.filters.reset}
                </button>
              </div>
            </div>
          </div>

          {/* SUMMARY */}
          <div className="grid grid-cols-3 border-b border-border-subtle md:grid-cols-6">
            <div className="border-r border-border-subtle p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.employees}
              </p>

              <p className="mt-1 text-2xl font-bold text-text">
                {summary.employees}
              </p>
            </div>

            <div className="border-r border-border-subtle p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.plannedHours}
              </p>

              <p className="mt-1 text-2xl font-bold text-cyan-600 dark:text-cyan-300">
                {summary.hours.toFixed(1)}
              </p>
              <p className="mt-1 text-[9px] font-semibold text-text-dim">
                {summary.regularHours.toFixed(1)} + {summary.overtimeHours.toFixed(1)} − {summary.uplHours.toFixed(1)} UPL
              </p>
            </div>

            <div className="border-r border-border-subtle p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.off}
              </p>

              <p className="mt-1 text-2xl font-bold text-slate-600 dark:text-slate-300">
                {summary.off}
              </p>
            </div>

            <div className="border-r border-border-subtle p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.month}
              </p>

              <p className="mt-1 text-sm font-bold text-text">
                {monthLabel}
              </p>
            </div>

            <div className="border-r border-border-subtle p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.source}
              </p>

              <p className="mt-1 text-sm font-bold text-text">
                {dailyAttendance.summary.shiftApi}
              </p>
            </div>

            <div className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-text-dim">
                {dailyAttendance.summary.mode}
              </p>

              <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-300">
                {dailyAttendance.summary.automatic}
              </p>
            </div>
          </div>

          {/* ERROR */}
          {error && (
            <div className="m-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-200">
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
                  <th className="sticky left-0 z-20 min-w-[52px] border-r border-b border-border bg-surface-hover px-3 py-3 text-center text-[10px] font-extrabold uppercase tracking-wide text-text-muted">
                    #
                  </th>

                  <th className="sticky left-[52px] z-20 min-w-[190px] border-r border-b border-border bg-surface-hover px-4 py-3 text-left text-[10px] font-extrabold uppercase tracking-wide text-text-muted">
                    {dailyAttendance.table.employee}
                  </th>

                  <th className="sticky left-[242px] z-20 min-w-[120px] border-r border-b border-border bg-surface-hover px-3 py-3 text-left text-[10px] font-extrabold uppercase tracking-wide text-text-muted">
                    {dailyAttendance.filters.department}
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

                      const isWeekend =
                        weekday === 0 ||
                        weekday === 6;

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
                          className={`min-w-[58px] border-r border-b px-1.5 py-2 text-center ${
                            isToday
                            ? "border-cyan-400 bg-cyan-200 text-slate-900 dark:border-cyan-400/60 dark:bg-cyan-500/30 dark:text-white"
                            : holiday
                              ? "border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600 dark:text-white"
                            : weekday === 0
                            ? "border-red-500 bg-red-500 text-white dark:border-red-400 dark:bg-red-500 dark:text-white"
                            : isWeekend
                                ? "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                                : "border-border bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-white"
                        }`}
                        >
                          <div className="text-[10px] font-black leading-none">
                            {pad(day)}
                          </div>

                          <div className="mt-1 text-[8px] font-bold uppercase tracking-wide opacity-70">
                            {weekdayLabel(
                              year,
                              monthIndex,
                              day,
                              language,
                            )}
                          </div>
                          {isToday && (
                            <span className="mx-auto mt-1 block size-1.5 rounded-full bg-emerald-500" />
                          )}
                        </th>
                      );
                    },
                  )}

                  <th className="min-w-[90px] border-b border-l border-border bg-slate-100 px-3 py-3 text-center text-[10px] font-black text-slate-800 dark:bg-slate-800 dark:text-white">
                    {language === "cn" ? "工作小时" : "Work Hours"}
                  </th>

                  <th className="min-w-[90px] border-r-2 border-b border-border bg-slate-100 px-3 py-3 text-center text-[10px] font-black text-slate-800 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.totalHours}
                  </th>

                  <th className="min-w-[50px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    X 1
                  </th>

                  <th className="min-w-[50px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    &gt;9
                  </th>

                  <th className="min-w-[55px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.annualLeave}
                  </th>

                  <th className="min-w-[55px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.sickLeave}  
                  </th>

                  <th className="min-w-[55px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.permission}
                  </th> 

                  <th className="min-w-[55px] border-r border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.absent} 
                  </th>

                  <th className="min-w-[55px] border-b border-border bg-slate-100 px-2 py-3 text-center text-[10px] font-black text-slate-700 dark:bg-slate-800 dark:text-white">
                    {dailyAttendance.table.off}   
                  </th> 
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={
                        totalDays + 12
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
                        totalDays + 12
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
                      rowIndex,
                    ) => (
                      <tr
                        key={
                          row.employee
                            .employee_no
                        }
                        className="group"
                      >
                        <td className="sticky left-0 z-20 border-r border-b border-border-subtle bg-surface px-3 text-center text-[10px] font-semibold text-text-dim group-hover:bg-surface-hover">
                          {rowIndex + 1}
                        </td>

                        <td className="sticky left-[52px] z-20 border-r border-b border-border-subtle bg-surface px-4 group-hover:bg-surface-hover">
                          <div className="min-w-[170px]">
                            <p className="truncate text-xs font-bold text-text">
                              {employeeName(
                                row.employee,
                              )}
                            </p>

                            <p className="mt-0.5 text-[10px] text-text-dim">
                              {
                                row
                                  .employee
                                  .employee_no
                              }
                            </p>
                          </div>
                        </td>

                        <td className="sticky left-[242px] z-20 border-r border-b border-border-subtle bg-surface px-3 group-hover:bg-surface-hover">
                          <span
                            className="block max-w-[110px] truncate text-[10px] font-medium text-text-muted"
                            title={
                              row.department
                            }
                          >
                            {
                              row.department
                            }
                          </span>
                        </td>

                        {row.values.map(
                          (
                            value,
                            index,
                          ) => {
                            const day =
                              index +
                              1;

                            const isToday =
                              todayYear ===
                                year &&
                              todayMonth ===
                                monthIndex &&
                              todayDay ===
                                day;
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
                              ? "text-red-600 dark:text-red-400"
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
                                className={`${cellClass(
                                  value,
                                )} ${
                                  isToday
                                    ? "bg-cyan-50/70 shadow-[inset_0_0_0_1px_rgb(34_211_238_/_0.18)] dark:bg-cyan-500/5 dark:shadow-[inset_0_0_18px_rgb(34_211_238_/_0.08)]"
                                    : ""
                                }`} 
                                title={`${day} ${monthLabel}: ${
                                  value ||
                                  "—"
                                }`}
                              >
                               <span className={holidayTextClass || undefined}>
                                 {value === "OFF"
                                  ? dailyAttendance.table.off
                                  : value || "—"}
                               </span>
                               {showCalculatedHours ? (
                                 <span className={`ml-1 text-[9px] font-bold ${holidayTextClass || "text-text-muted"}`}>
                                   + {extraHoursToDisplay.toFixed(1)}h
                                 </span>
                               ) : null}
                               {showRemainingLeaveHours ? (
                                 <span className="ml-1 text-[9px] font-bold text-text-muted">
                                   − {permissionHoursDeducted.toFixed(1)}h
                                 </span>
                               ) : null}
                              </td>
                            );
                          },
                        )}

                        <td className="min-w-[90px] border-b border-l border-border-subtle bg-surface-hover px-3 text-center text-xs font-black text-text">
                          {row.workHours.toFixed(1)}
                          <div className="mt-0.5 text-[8px] font-semibold text-text-dim">
                            {row.normalWorkHours.toFixed(1)}
                            {row.holidayWorkHours > 0 && (
                              <span className="font-black text-red-600 dark:text-red-400">
                                {" "}+ {row.holidayWorkHours.toFixed(1)} {language === "cn" ? "libur" : "holiday"}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="min-w-[90px] border-r-2 border-b border-border-subtle bg-surface-hover px-3 text-center text-xs font-black text-text">
                          {row.totalHours.toFixed(
                            1,
                          )}
                          <div className="mt-0.5 text-[8px] font-semibold text-text-dim">
                            {row.workHours > MONTHLY_STANDARD_HOURS
                              ? (language === "cn" ? "超过173: 1.5x / libur 2x" : "Over 173: 1.5x / holiday 2x")
                              : (language === "cn" ? "173 以内: 1x" : "Within 173: 1x")}
                          </div>
                        </td>

                        <td className="min-w-[50px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.x1}
                        </td>

                        <td className="min-w-[50px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.over9}
                        </td>

                        <td className="min-w-[55px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.al}
                        </td>

                        <td className="min-w-[55px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.mc}
                        </td>

                        <td className="min-w-[55px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.upl}
                        </td>

                        <td className="min-w-[55px] border-r border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
                          {row.absent}
                        </td>

                        <td className="min-w-[55px] border-b border-border-subtle bg-surface-hover px-2 text-center text-[10px] font-black text-text">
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
      className={`rounded-xl border border-border bg-surface transition-[border-color,box-shadow,background-color] duration-300 hover:border-cyan-400/20 hover:shadow-[0_12px_32px_rgba(8,47,73,0.12)] ${className}`}
    >
      {children}
    </div>
  );
}
