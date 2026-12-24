"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { useLang } from "@/lib/i18n";
import { organizationLanguageValue } from "@/lib/organization/copy";
import { Skeleton } from "@/components/ui/Skeleton";
import { organizationText } from "@/lib/organization/copy";

type Employee = {
  id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  division_name_en: string | null;
  division_name_cn: string | null;
  employment_status: string | null;
  include_in_attendance?: boolean | number | string | null;
};

type ScheduleRow = {
  id: number;
  employee_no: string;
  schedule_date: string;
  schedule_type: "1" | "4" | "D" | "N" | "OFF";
};

type AttendanceStatus = "WORK" | "OFF" | "AL" | "MC" | "UPL" | "ABSENT";

type AttendanceDailyRow = {
  employee_no: string;
  attendance_date: string;
  attendance_value:
    | "10.5"
    | "8"
    | "4"
    | "OFF"
    | "AL"
    | "MC"
    | "UPL"
    | "A";
  planned_hours: number | string;
  offday_regular_hours?: number | string;
  overtime_hours?: number | string;
};

const API_EMPLOYEES = "/api/organization/employees?limit=100";
const API_SCHEDULES = "/api/organization/shift-management/schedules";
const API_DAILY = "/api/organization/attendance/daily";

function toDateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function plannedHours(schedule: ScheduleRow["schedule_type"]) {
  if (schedule === "D" || schedule === "N") return 10.5;
  if (schedule === "1") return 8;
  if (schedule === "4") return 4;
  return 0;
}

function cn(type: string, language: "en" | "cn") {
  const dict: Record<string, [string, string]> = {
    title: ["Attendance Management", "考勤管理"],
    subtitle: [
      "Automatic daily attendance based on schedule and approved requests",
      "根据排班和已批准申请自动生成每日考勤",
    ],
    present: ["Present", "出勤"],
    leaveStat: ["Leave", "请假"],
    sick: ["Sick", "病假"],
    permission: ["Permission", "外出"],
    absent: ["Absent", "缺勤"],
    plannedHours: ["Planned Hours", "计划工时"],
    employee: ["Employee", "员工"],
    schedule: ["Schedule", "排班"],
    result: ["Result", "结果"],
    today: ["Today", "今天"],
    search: ["Search employee...", "搜索员工..."],
    allDepartments: ["All Departments", "全部部门"],
    automatic: ["Automatic", "自动"],
    sync: ["Schedule source: Shift Management", "排班来源：班次管理"],
    note: [
      "Work hours are calculated from the planned shift. Approved AL / MC / UPL requests override the daily result.",
      "工时根据排班自动计算。已批准的 AL / MC / UPL 申请会覆盖当天考勤结果。",
    ],
  };

  return dict[type]?.[organizationLanguageValue(language, 0, 1)] ?? type;
}

function statusLabel(status: AttendanceStatus, language: "en" | "cn") {
  const dict: Record<AttendanceStatus, [string, string]> = {
    WORK: ["Present", "出勤"],
    OFF: ["OFF", "休息"],
    AL: ["Annual Leave", "年假"],
    MC: ["Sick Leave", "病假"],
    UPL: ["Permission", "外出"],
    ABSENT: ["Absent", "缺勤"],
  };

  return dict[status][organizationLanguageValue(language, 0, 1)];
}

function Badge({
  status,
  language,
}: {
  status: AttendanceStatus;
  language: "en" | "cn";
}) {
  const classes: Record<AttendanceStatus, string> = {
    WORK:
      "border-emerald-400 bg-emerald-500 text-white shadow-sm",
    OFF:
      "border-rose-400 bg-rose-500 text-white shadow-sm",
    AL:
      "border-blue-400 bg-blue-500 text-white shadow-sm",
    MC:
      "border-violet-400 bg-violet-500 text-white shadow-sm",
    UPL:
      "border-indigo-400 bg-indigo-500 text-white shadow-sm",
    ABSENT:
      "border-red-400 bg-red-500 text-white shadow-sm",
  };

  return (
    <span
      className={`attendance-badge inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[10px] font-extrabold ${classes[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {statusLabel(status, language)}
    </span>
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
    <div className={`rounded-xl border border-border bg-surface transition-[border-color,box-shadow,background-color] duration-300 hover:border-cyan-400/20 hover:shadow-[0_12px_32px_rgba(8,47,73,0.12)] ${className}`}>
      {children}
    </div>
  );
}

export default function AttendanceOverviewPage() {
  const { lang } = useLang();
  const language: "en" | "cn" = lang === "cn" ? "cn" : "en";

  const [date, setDate] = useState(() => new Date());
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [dailyAttendance, setDailyAttendance] = useState<AttendanceDailyRow[]>([]);
  const [department, setDepartment] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const year = date.getFullYear();
  const month = date.getMonth();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const [employeeResponse, scheduleResponse, dailyAttendanceResponse] =
          await Promise.all([
            fetch(API_EMPLOYEES, { cache: "no-store" }),
            fetch(
              `${API_SCHEDULES}?year=${year}&month=${month + 1}`,
              { cache: "no-store" },
            ),
            fetch(
              `${API_DAILY}?year=${year}&month=${month + 1}`,
              { cache: "no-store" },
            ),
          ]);

        if (
          !employeeResponse.ok ||
          !scheduleResponse.ok ||
          !dailyAttendanceResponse.ok
        ) {
          throw new Error("Failed to load attendance data.");
        }

        const employeeJson =
          (await employeeResponse.json()) as { data?: Employee[] };
        const scheduleJson =
          (await scheduleResponse.json()) as { data?: ScheduleRow[] };
        const dailyAttendanceJson =
          (await dailyAttendanceResponse.json()) as {
            data?: AttendanceDailyRow[];
          };

        if (cancelled) return;

        setEmployees(
          (employeeJson.data ?? []).filter(
            (employee) =>
              employee.employee_no &&
              employee.employment_status === "Active" &&
              employee.employee_no !== "SUPERADMIN" &&
              (employee.include_in_attendance === undefined ||
                employee.include_in_attendance === null ||
                employee.include_in_attendance === true ||
                employee.include_in_attendance === 1 ||
                employee.include_in_attendance === "1"),
          ),
        );
        setSchedules(scheduleJson.data ?? []);
        setDailyAttendance(dailyAttendanceJson.data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error
              ? e.message
              : "Failed to load attendance data.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [year, month]);

  const scheduleMap = useMemo(
    () =>
      new Map(
        schedules.map((row) => [
          `${row.employee_no}|${String(row.schedule_date).slice(0, 10)}`,
          row,
        ]),
      ),
    [schedules],
  );

  const dailyAttendanceMap = useMemo(
    () =>
      new Map(
        dailyAttendance.map((row) => [
          `${row.employee_no}|${String(row.attendance_date).slice(0, 10)}`,
          row,
        ]),
      ),
    [dailyAttendance],
  );

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          employees
            .map(
              (employee) =>
                organizationLanguageValue(language, employee.division_name_en || employee.division_name_cn, employee.division_name_cn || employee.division_name_en),
            )
            .filter(Boolean),
        ),
      ).sort() as string[],
    [employees, language],
  );

  const employeesFiltered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return employees.filter((employee) => {
      const employeeDepartment =
        organizationLanguageValue(language, employee.division_name_en || employee.division_name_cn, employee.division_name_cn || employee.division_name_en);

      const matchesDepartment =
        department === "all" || employeeDepartment === department;

      const haystack =
        `${employee.employee_no} ${employee.name_en ?? ""} ${
          employee.name_cn ?? ""
        }`.toLowerCase();

      const matchesSearch = !query || haystack.includes(query);

      return matchesDepartment && matchesSearch;
    });
  }, [employees, search, department, language]);

  const dailyRows = useMemo(() => {
    const dateKey = toDateKey(date);

    return employeesFiltered.map((employee) => {
      const schedule = scheduleMap.get(
        `${employee.employee_no}|${dateKey}`,
      );
      const daily = dailyAttendanceMap.get(
        `${employee.employee_no}|${dateKey}`,
      );

      let result: AttendanceStatus = "ABSENT";
      let hours = 0;
      const overtimeHours = Number(daily?.overtime_hours ?? 0);

      if (daily) {
        switch (daily.attendance_value) {
          case "OFF":
            result = "OFF";
            break;
          case "AL":
            result = "AL";
            break;
          case "MC":
            result = "MC";
            break;
          case "UPL":
            result = "UPL";
            break;
          case "A":
            result = "ABSENT";
            break;
          default:
            result = "WORK";
            break;
        }

        hours =
          (Number(daily.planned_hours) || 0) +
          (Number(daily.offday_regular_hours) || 0) +
          overtimeHours;
      } else if (schedule?.schedule_type === "OFF") {
        result = "OFF";
      } else if (schedule) {
        result = "WORK";
        hours = plannedHours(schedule.schedule_type);
      }

      return {
        employee,
        schedule: schedule?.schedule_type ?? "—",
        result,
        hours,
        overtimeHours,
      };
    });
  }, [
    date,
    employeesFiltered,
    scheduleMap,
    dailyAttendanceMap,
  ]);

  const stats = useMemo(() => {
    const value = {
      WORK: 0,
      OFF: 0,
      AL: 0,
      MC: 0,
      UPL: 0,
      ABSENT: 0,
      hours: 0,
    };

    for (const row of dailyRows) {
      value[row.result] += 1;
      value.hours += row.hours;
    }

    return value;
  }, [dailyRows]);

  const monthLabel = date.toLocaleString(
    organizationLanguageValue(language, "en-US", "zh-CN"),
    {
      month: "long",
      year: "numeric",
    },
  );

  const todayLabel = date.toLocaleDateString(
    organizationLanguageValue(language, "en-US", "zh-CN"),
    {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    },
  );

  return (
    <OrganizationGate
      allow={(access) =>
        access.canViewOrganizationAttendance || access.canManageOrganizationAttendance
      }
    >
    <AppShell title={cn("title", language)}>
      <div className="shift-management-page min-h-full space-y-5 p-5 md:p-6 xl:p-8 text-text">
        <style>{`
          button:not(:disabled),
          select:not(:disabled) { cursor: pointer; }
          button:disabled,
          select:disabled { cursor: not-allowed; }

          .shift-management-page .shift-card-hover {
            transition:
              border-color .25s ease,
              box-shadow .25s ease,
              background-color .25s ease;
          }



          /* Sharper, higher-contrast typography. Logic/layout unchanged. */
          .shift-management-page {
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            text-rendering: geometricPrecision;
            font-synthesis-weight: none;
          }

          .shift-management-page h1,
          .shift-management-page h2,
          .shift-management-page h3,
          .shift-management-page th,
          .shift-management-page button,
          .shift-management-page select,
          .shift-management-page input {
            text-rendering: geometricPrecision;
          }

          .shift-management-page .text-text {
            color: rgb(15 23 42) !important;
          }

          .shift-management-page .text-text-muted {
            color: rgb(51 65 85) !important;
          }

          .shift-management-page .text-text-dim {
            color: rgb(71 85 105) !important;
          }

          .dark .shift-management-page .text-text,
          [data-theme="dark"] .shift-management-page .text-text {
            color: rgb(248 250 252) !important;
          }

          .dark .shift-management-page .text-text-muted,
          [data-theme="dark"] .shift-management-page .text-text-muted {
            color: rgb(203 213 225) !important;
          }

          .dark .shift-management-page .text-text-dim,
          [data-theme="dark"] .shift-management-page .text-text-dim {
            color: rgb(148 163 184) !important;
          }

          .shift-management-page .text-\[8px\],
          .shift-management-page .text-\[9px\],
          .shift-management-page .text-\[10px\] {
            -webkit-font-smoothing: antialiased;
          }

          .shift-management-page .shift-card-hover:hover {
            border-color: rgb(34 211 238 / .20);
            box-shadow: 0 12px 32px rgb(8 47 73 / .12);
          }

          .shift-management-page {
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            text-rendering: optimizeLegibility;
          }

          .shift-management-page .text-text {
            color: rgb(15 23 42) !important;
          }

          .shift-management-page .text-text-muted {
            color: rgb(51 65 85) !important;
          }

          .shift-management-page .text-text-dim {
            color: rgb(71 85 105) !important;
          }

          .dark .shift-management-page .text-text,
          [data-theme="dark"] .shift-management-page .text-text {
            color: rgb(248 250 252) !important;
          }

          .dark .shift-management-page .text-text-muted,
          [data-theme="dark"] .shift-management-page .text-text-muted {
            color: rgb(203 213 225) !important;
          }

          .dark .shift-management-page .text-text-dim,
          [data-theme="dark"] .shift-management-page .text-text-dim {
            color: rgb(148 163 184) !important;
          }

          .shift-management-page th,
          .shift-management-page td,
          .shift-management-page button,
          .shift-management-page select,
          .shift-management-page input {
            text-rendering: optimizeLegibility;
          }
        `}</style>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-500/5 text-lg font-bold text-cyan-300">
                ◎
              </div>

              <div>
                <h1 className="text-lg font-semibold text-text">
                  {cn("title", language)}
                </h1>
                <p className="mt-0.5 text-[10px] text-text-dim">
                  {cn("subtitle", language)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDate(new Date(year, month - 1, 1))}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-bold text-text transition hover:border-cyan-500 hover:bg-surface-hover"
            >
              ←
            </button>

            <button
              type="button"
              onClick={() => setDate(new Date())}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold text-text transition hover:border-cyan-500 hover:bg-surface-hover"
            >
              {cn("today", language)}
            </button>

            <div className="min-w-36 rounded-lg bg-cyan-500 px-4 py-2 text-center text-sm font-extrabold text-white shadow-sm">
                {monthLabel}
                </div>

            <button
              type="button"
              onClick={() => setDate(new Date(year, month + 1, 1))}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-bold text-text transition hover:border-cyan-500 hover:bg-surface-hover"
            >
              →
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[
            ["present", stats.WORK],
            ["leaveStat", stats.AL],
            ["sick", stats.MC],
            ["permission", stats.UPL],
            ["absent", stats.ABSENT],
            ["plannedHours", stats.hours.toFixed(1)],
          ].map(([labelKey, value]) => (
            <Card key={String(labelKey)} className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-text-dim">
                {cn(String(labelKey), language)}
              </p>
              <p className="mt-2 text-2xl font-black text-text">{value}</p>
              {labelKey === "plannedHours" && (
                <p className="mt-1 text-[10px] text-text-muted">
                  {cn("automatic", language)}
                </p>
              )}
            </Card>
          ))}
        </div>

        <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border-subtle p-5 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-sm font-bold text-text">
                  {cn("today", language)} · {todayLabel}
                </h2>
                <p className="mt-1 text-[10px] text-text-muted">
                  {cn("sync", language)}
                </p>
              </div>

              <Badge status="WORK" language={language} />
            </div>

            <div className="border-b border-border-subtle bg-surface-hover p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-text-dim">
                    {organizationText("searchEmployee2", language)}
                  </label>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={cn("search", language)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-xs text-text outline-none transition placeholder:text-text-dim focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-text-dim">
                    {organizationText("department", language)}
                  </label>
                  <select
                    value={department}
                    onChange={(event) => setDepartment(event.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-xs text-text outline-none focus:border-cyan-500"
                  >
                    <option value="all">
                      {cn("allDepartments", language)}
                    </option>
                    {departments.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead className="bg-surface-hover text-[10px] uppercase tracking-wide text-text-dim">
                  <tr>
                    <th className="px-5 py-3">
                      {cn("employee", language)}
                    </th>
                    <th className="px-4 py-3">
                      {cn("schedule", language)}
                    </th>
                    <th className="px-4 py-3">
                      {cn("result", language)}
                    </th>
                    <th className="px-4 py-3"> {organizationText("hours", language)}</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }, (_, rowIndex) => (
                      <tr key={rowIndex}>
                        {Array.from({ length: 4 }, (_, cellIndex) => (
                          <td key={cellIndex} className="px-5 py-3">
                            <Skeleton className="h-3 w-20" />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : dailyRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-12 text-center text-xs text-text-muted"
                      >
                        {organizationText(
                          "noAttendanceRecords",
                          language,
                        )}
                      </td>
                    </tr>
                  ) : (
                    dailyRows.slice(0, 10).map((row) => (
                      <tr
                        key={row.employee.employee_no}
                        className="border-t border-border-subtle transition hover:bg-surface-hover/60"
                      >
                        <td className="px-5 py-3">
                          <p className="text-xs font-bold text-text">
                            {organizationLanguageValue(language, row.employee.name_en || row.employee.name_cn, row.employee.name_cn || row.employee.name_en)}
                          </p>
                          <p className="mt-0.5 text-[10px] text-text-dim">
                            {row.employee.employee_no}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-xs font-bold text-text">
                          {row.schedule}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Badge status={row.result} language={language} />
                            {row.overtimeHours > 0 ? (
                              <span className="inline-flex rounded bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                                OT {row.overtimeHours.toFixed(row.overtimeHours % 1 ? 1 : 0)}h
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs font-bold text-text">
                          {row.hours ? row.hours.toFixed(1) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-text">
                  {organizationText("attendanceRule", language)}
                </h2>
                <p className="mt-1 text-[10px] text-text-muted">
                  {organizationText("automaticResultPriority", language)}
                </p>
              </div>

              <span className="attendance-auto-badge rounded-sm border border-cyan-500 bg-cyan-500 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm">
                {organizationText("auto", language)}
              </span>
            </div>

           <div className="mt-5 space-y-3">
                {[
                    ["D / N", "10.5 h"],
                    ["1", "8 h"],
                    ["4", "4 h"],
                    ["OFF", organizationText("off", language)],
                    [
                    "AL / MC / UPL",
                    organizationText("overrideResult", language),
                    ],
                ].map(([left, right]) => (
                <div
                  key={left}
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-hover px-4 py-3"
                >
                  <span className="text-xs font-bold text-text">{left}</span>
                  <span className="text-xs font-extrabold text-text">
                    {right}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-[10px] leading-5 text-text-muted">
              {cn("note", language)}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
    </OrganizationGate>
  );
}
