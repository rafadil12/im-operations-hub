"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { useLang } from "@/lib/i18n";
import { useToast } from "@/components/ui/ToastProvider";

type ScheduleCode = "D" | "N" | "1" | "4" | "OFF";

type EmployeeRow = {
  id: number;
  employee_no: string;
  name_en?: string | null;
  name_cn?: string | null;
  division_name?: string | null;
  department_name?: string | null;
  employment_status?: string | null;
  include_in_schedule?: boolean | number | string | null;
};

type ScheduleRow = {
  employee_no: string;
  schedule_date: string;
  schedule_type: string | null;
  rotation_rule_id?: number | null;
};

type PendingChange = {
  employeeNo: string;
  date: string;
  oldValue: string;
  newValue: ScheduleCode | null;
};

const SHIFT_OPTIONS: ScheduleCode[] = ["D", "N", "1", "4", "OFF"];
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_CN = ["日", "一", "二", "三", "四", "五", "六"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function cellBadgeClass(code: string | null): string {
  switch (code) {
    case "D":
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800";
    case "N":
      return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800";
    case "1":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "4":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "OFF":
      return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    default:
      return "bg-white text-slate-400 border-slate-200 dark:bg-slate-900 dark:text-slate-500 dark:border-slate-800";
  }
}

function EditCurrentScheduleView() {
  const { t } = useLang();
  const { success: toastSuccess, error: toastError } = useToast();
  const isCn = t.safety.management === "安全管理";

  const now = useMemo(() => new Date(), []);
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const todayDay = now.getDate();
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = now.toLocaleString(isCn ? "zh-CN" : "en-US", {
    month: "long",
    year: "numeric",
  });

  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [scheduleMap, setScheduleMap] = useState<
    Record<string, { type: string; isManual: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [pending, setPending] = useState<Record<string, PendingChange>>({});
  const [activeCell, setActiveCell] = useState<{
    employeeNo: string;
    date: string;
  } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [empRes, schRes] = await Promise.all([
        fetch("/api/organization/employees?limit=200", { cache: "no-store" }),
        fetch(
          `/api/organization/shift-management/schedules?year=${year}&month=${month}&_=${Date.now()}`,
          { cache: "no-store" },
        ),
      ]);
      const empJson = (await empRes.json()) as { data?: EmployeeRow[] };
      const schJson = (await schRes.json()) as { data?: ScheduleRow[] };

      const active = (empJson.data ?? []).filter(
        (e) =>
          e.employee_no &&
          e.employee_no !== "SUPERADMIN" &&
          e.employment_status === "Active" &&
          (e.include_in_schedule === undefined ||
            e.include_in_schedule === null ||
            e.include_in_schedule === true ||
            e.include_in_schedule === 1 ||
            e.include_in_schedule === "1"),
      );
      setEmployees(active);

      const map: Record<string, { type: string; isManual: boolean }> = {};
      for (const row of schJson.data ?? []) {
        const d = String(row.schedule_date).slice(0, 10);
        if (!row.employee_no || !d) continue;
        map[`${row.employee_no}|${d}`] = {
          type: String(row.schedule_type ?? ""),
          isManual: row.rotation_rule_id === null || row.rotation_rule_id === undefined,
        };
      }
      setScheduleMap(map);
    } catch (err) {
      toastError(
        err instanceof Error ? err.message : "Failed to load current-month schedule.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [empRes, schRes] = await Promise.all([
          fetch("/api/organization/employees?limit=200", { cache: "no-store" }),
          fetch(
            `/api/organization/shift-management/schedules?year=${year}&month=${month}&_=${Date.now()}`,
            { cache: "no-store" },
          ),
        ]);
        const empJson = (await empRes.json()) as { data?: EmployeeRow[] };
        const schJson = (await schRes.json()) as { data?: ScheduleRow[] };
        if (cancelled) return;

        const active = (empJson.data ?? []).filter(
          (e) =>
            e.employee_no &&
            e.employee_no !== "SUPERADMIN" &&
            e.employment_status === "Active" &&
            (e.include_in_schedule === undefined ||
              e.include_in_schedule === null ||
              e.include_in_schedule === true ||
              e.include_in_schedule === 1 ||
              e.include_in_schedule === "1"),
        );
        setEmployees(active);

        const map: Record<string, { type: string; isManual: boolean }> = {};
        for (const row of schJson.data ?? []) {
          const d = String(row.schedule_date).slice(0, 10);
          if (!row.employee_no || !d) continue;
          map[`${row.employee_no}|${d}`] = {
            type: String(row.schedule_type ?? ""),
            isManual: row.rotation_rule_id === null || row.rotation_rule_id === undefined,
          };
        }
        setScheduleMap(map);
      } catch (err) {
        if (!cancelled) {
          toastError(
            err instanceof Error ? err.message : "Failed to load current-month schedule.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  const divisions = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      const d = (e.division_name || e.department_name || "").trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (divisionFilter !== "all") {
        const d = (e.division_name || e.department_name || "").trim();
        if (d !== divisionFilter) return false;
      }
      if (!q) return true;
      return (
        e.employee_no.toLowerCase().includes(q) ||
        (e.name_en ?? "").toLowerCase().includes(q) ||
        (e.name_cn ?? "").toLowerCase().includes(q)
      );
    });
  }, [employees, divisionFilter, search]);

  const employeeNameByNo = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of employees) {
      const name = isCn ? e.name_cn || e.name_en || e.employee_no : e.name_en || e.name_cn || e.employee_no;
      m.set(e.employee_no, name);
    }
    return m;
  }, [employees, isCn]);

  const pendingList = useMemo(() => Object.values(pending), [pending]);

  function applyCellValue(
    employeeNo: string,
    date: string,
    newValue: ScheduleCode | null,
  ) {
    const key = `${employeeNo}|${date}`;
    const existing = scheduleMap[key]?.type ?? "";
    setPending((prev) => {
      const next = { ...prev };
      if (newValue !== null && newValue === existing) {
        delete next[key];
      } else {
        next[key] = {
          employeeNo,
          date,
          oldValue: existing || "-",
          newValue,
        };
      }
      return next;
    });
    setActiveCell(null);
  }

  function revertCell(employeeNo: string, date: string) {
    const key = `${employeeNo}|${date}`;
    setPending((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setActiveCell(null);
  }

  async function handleConfirmSave() {
    if (pendingList.length === 0 || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/organization/shift-management/edit-current", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          changes: pendingList.map((c) => ({
            employeeNo: c.employeeNo,
            date: c.date,
            scheduleType: c.newValue,
          })),
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save changes.");
      }
      toastSuccess(
        isCn
          ? `已保存 ${pendingList.length} 项排班更改。`
          : `Saved ${pendingList.length} schedule change(s).`,
      );
      setPending({});
      setConfirmOpen(false);
      await loadData();
    } catch (err) {
      toastError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  }

  const days = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        const date = `${year}-${pad2(month)}-${pad2(day)}`;
        const weekday = new Date(year, month - 1, day).getDay();
        const isLocked = day <= todayDay;
        const isToday = day === todayDay;
        return { day, date, weekday, isLocked, isToday };
      }),
    [daysInMonth, year, month, todayDay],
  );

  return (
    <OrganizationGate
      allow={(access) => access.canEditCurrentOrganizationShiftSchedule}
    >
      <AppShell
        title={isCn ? "编辑当月排班" : "Edit Current Month Schedule"}
      >
        <div className="min-h-full space-y-4 bg-slate-50/70 p-4 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
          {/* Header bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Link
                  href="/organization/shift"
                  className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ← {isCn ? "返回排班" : "Back to Shift"}
                </Link>
                <h1 className="text-base font-bold">
                  {isCn ? "编辑当月排班" : "Edit Schedule"} · {monthLabel}
                </h1>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isCn
                  ? "仅可编辑明天至本月底的排班。今天及之前日期已锁定（请假/缺勤请走 Leave/Permission）。"
                  : "Editable from tomorrow until month-end. Today and past dates are locked (use Leave/Permission for past adjustments)."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {isCn ? "未保存更改" : "Unsaved"}: {pendingList.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPending({});
                  setActiveCell(null);
                }}
                disabled={pendingList.length === 0 || saving}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {isCn ? "取消" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={pendingList.length === 0 || saving}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-cyan-600 dark:hover:bg-cyan-500"
              >
                {isCn ? "保存更改" : "Save Changes"}
              </button>
            </div>
          </div>

          {/* Filter & Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">
                  {isCn ? "所有部门" : "All Divisions"}
                </option>
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isCn ? "搜索姓名或工号..." : "Search name or NIK..."}
                className="h-8 w-56 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-cyan-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>D 08–20</span>
              <span>·</span>
              <span>N 20–08</span>
              <span>·</span>
              <span>1 08–17</span>
              <span>·</span>
              <span>4 4h</span>
              <span>·</span>
              <span>OFF</span>
              <span>·</span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                * {isCn ? "未保存" : "Unsaved"}
              </span>
            </div>
          </div>

          {/* Matrix Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isCn ? "加载中..." : "Loading..."}
              </div>
            ) : (
              <table className="w-max min-w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
                    <th className="sticky left-0 z-20 min-w-48 border-r border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      {isCn ? "员工" : "Employee"} ({filteredEmployees.length})
                    </th>
                    {days.map((d) => (
                      <th
                        key={d.date}
                        className={`min-w-12 border-r border-slate-200 px-1.5 py-2 text-center font-semibold dark:border-slate-800 ${
                          d.isToday
                            ? "bg-cyan-50 text-cyan-800 ring-1 ring-inset ring-cyan-300 dark:bg-cyan-950/60 dark:text-cyan-200"
                            : d.isLocked
                              ? "bg-slate-100/80 text-slate-400 dark:bg-slate-900/60 dark:text-slate-500"
                              : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <div>{d.day}</div>
                        <div className="text-[10px] font-normal">
                          {isCn ? WEEKDAY_CN[d.weekday] : WEEKDAY_EN[d.weekday]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((emp) => {
                    const displayName = isCn
                      ? emp.name_cn || emp.name_en || emp.employee_no
                      : emp.name_en || emp.name_cn || emp.employee_no;
                    return (
                      <tr
                        key={emp.employee_no}
                        className="border-b border-slate-100 hover:bg-slate-50/50 dark:border-slate-800/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                          <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {displayName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {emp.employee_no}
                          </div>
                        </td>
                        {days.map((d) => {
                          const key = `${emp.employee_no}|${d.date}`;
                          const base = scheduleMap[key];
                          const draft = pending[key];
                          const shown = draft
                            ? draft.newValue === null
                              ? "↺"
                              : draft.newValue
                            : base?.type || "-";
                          const isOpen =
                            activeCell?.employeeNo === emp.employee_no &&
                            activeCell?.date === d.date;

                          return (
                            <td
                              key={d.date}
                              className={`relative border-r border-slate-100 p-1 text-center dark:border-slate-800/70 ${
                                d.isToday
                                  ? "bg-cyan-50/40 dark:bg-cyan-950/20"
                                  : d.isLocked
                                    ? "bg-slate-100/60 dark:bg-slate-900/50"
                                    : ""
                              }`}
                            >
                              <button
                                type="button"
                                disabled={d.isLocked}
                                onClick={() =>
                                  setActiveCell(
                                    isOpen
                                      ? null
                                      : { employeeNo: emp.employee_no, date: d.date },
                                  )
                                }
                                className={`inline-flex h-7 w-10 items-center justify-center rounded border text-[11px] font-bold transition ${
                                  d.isLocked
                                    ? "cursor-not-allowed border-transparent bg-transparent text-slate-400"
                                    : `${cellBadgeClass(shown === "-" || shown === "↺" ? null : shown)} hover:ring-2 hover:ring-cyan-400/50`
                                } ${
                                  draft
                                    ? "ring-2 ring-amber-400 dark:ring-amber-500"
                                    : ""
                                }`}
                              >
                                {shown}
                                {draft ? "*" : ""}
                              </button>

                              {isOpen && !d.isLocked && (
                                <div className="absolute left-1/2 top-full z-30 mt-1 w-44 -translate-x-1/2 rounded-lg border border-slate-200 bg-white p-2 text-left shadow-lg dark:border-slate-700 dark:bg-slate-900">
                                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                                    <span>{d.date}</span>
                                    <button
                                      type="button"
                                      onClick={() => setActiveCell(null)}
                                      className="text-slate-400 hover:text-slate-700"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-5 gap-1">
                                    {SHIFT_OPTIONS.map((opt) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          applyCellValue(emp.employee_no, d.date, opt)
                                        }
                                        className={`rounded border py-1 text-[10px] font-bold ${cellBadgeClass(opt)} hover:ring-1 hover:ring-cyan-500`}
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="mt-1.5 flex gap-1">
                                    {draft && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          revertCell(emp.employee_no, d.date)
                                        }
                                        className="flex-1 rounded border border-slate-200 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                                      >
                                        {isCn ? "撤销" : "Undo"}
                                      </button>
                                    )}
                                    {base?.isManual && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          applyCellValue(emp.employee_no, d.date, null)
                                        }
                                        className="flex-1 rounded border border-rose-200 py-1 text-[10px] font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                      >
                                        {isCn ? "恢复生成" : "Clear manual"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Confirm Modal */}
        {confirmOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isCn ? "确认保存排班更改" : "Confirm Schedule Changes"} (
                {pendingList.length})
              </h2>
              <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left font-semibold">
                        {isCn ? "员工" : "Employee"}
                      </th>
                      <th className="px-2.5 py-1.5 text-left font-semibold">
                        {isCn ? "日期" : "Date"}
                      </th>
                      <th className="px-2.5 py-1.5 text-left font-semibold">
                        {isCn ? "变更" : "Change"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingList.map((item) => (
                      <tr
                        key={`${item.employeeNo}|${item.date}`}
                        className="border-t border-slate-100 dark:border-slate-800"
                      >
                        <td className="px-2.5 py-1.5">
                          {employeeNameByNo.get(item.employeeNo) ?? item.employeeNo}
                        </td>
                        <td className="px-2.5 py-1.5">{item.date}</td>
                        <td className="px-2.5 py-1.5 font-semibold">
                          {item.oldValue} →{" "}
                          {item.newValue === null
                            ? isCn
                              ? "清除手动"
                              : "Clear manual"
                            : item.newValue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  disabled={saving}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  {isCn ? "返回" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmSave()}
                  disabled={saving}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-cyan-600 dark:hover:bg-cyan-500"
                >
                  {saving
                    ? isCn
                      ? "保存中..."
                      : "Saving..."
                    : isCn
                      ? "确认保存"
                      : "Confirm Save"}
                </button>
              </div>
            </div>
          </div>
        )}
      </AppShell>
    </OrganizationGate>
  );
}

export default function EditCurrentSchedulePage() {
  return <EditCurrentScheduleView />;
}
