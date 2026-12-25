"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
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
  division_name_en?: string | null;
  division_name_cn?: string | null;
  employment_status?: string | null;
  include_in_schedule?: boolean | number | string | null;
};

type ScheduleRow = {
  employee_no: string;
  schedule_date: string;
  schedule_type: string | null;
  rotation_rule_id?: number | null;
};

type ShiftMasterRow = {
  shift_code: string;
  start_time: string | null;
  end_time: string | null;
  effective_from: string | null;
};

type PendingChange = {
  employeeNo: string;
  date: string;
  oldValue: string;
  newValue: ScheduleCode | null;
};

type PopoverState = {
  employeeNo: string;
  date: string;
  top: number;
  left: number;
  above: boolean;
};

type LegendItem = { code: ScheduleCode; label: string };

const SHIFT_OPTIONS: ScheduleCode[] = ["D", "N", "1", "4", "OFF"];
const MASTER_CODE_BY_SCHEDULE: Record<Exclude<ScheduleCode, "OFF">, string> = {
  D: "D/S",
  N: "N/S",
  "1": "1",
  "4": "4",
};
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_CN = ["日", "一", "二", "三", "四", "五", "六"];

const POPOVER_WIDTH = 192;
const POPOVER_HEIGHT_ESTIMATE = 150;
const POPOVER_GAP = 6;

/*
 * Theme variables live on `.ec-vars` so they also apply to the popover,
 * which is rendered into document.body (outside `.ec-page`).
 */
const PAGE_STYLES = `
  .ec-vars {
    --ec-page: #f7f9fc;
    --ec-card: #ffffff;
    --ec-panel: #f8fafc;
    --ec-panel-strong: #eef2f7;
    --ec-border: #e3e8ef;
    --ec-text: #172033;
    --ec-muted: #5c687a;
    --ec-dim: #8b96a8;
    --ec-head: #f5f7fa;
    --ec-locked: #f1f4f8;
    --ec-today: rgba(14,165,233,.10);
    --ec-today-ring: rgba(14,165,233,.45);
    --ec-pending: #f59e0b;
    --ec-primary: #172033;
    --ec-primary-hover: #26324a;
    --ec-primary-text: #ffffff;
    --ec-d-bg: #f0f9ff; --ec-d-border: #bae6fd; --ec-d-text: #0369a1;
    --ec-n-bg: #f5f3ff; --ec-n-border: #ddd6fe; --ec-n-text: #6d28d9;
    --ec-1-bg: #ecfdf5; --ec-1-border: #a7f3d0; --ec-1-text: #047857;
    --ec-4-bg: #fffbeb; --ec-4-border: #fde68a; --ec-4-text: #b45309;
    --ec-off-bg: #fef2f2; --ec-off-border: #fecaca; --ec-off-text: #ef4444;
  }
  [data-theme="dark"] .ec-vars {
    --ec-page: #080d15;
    --ec-card: #0f1621;
    --ec-panel: #121a27;
    --ec-panel-strong: #1a2536;
    --ec-border: #202b3a;
    --ec-text: #e8edf4;
    --ec-muted: #9aa8ba;
    --ec-dim: #6f7d92;
    --ec-head: #121b29;
    --ec-locked: #0b111a;
    --ec-today: rgba(56,189,248,.08);
    --ec-today-ring: rgba(56,189,248,.40);
    --ec-pending: #fbbf24;
    --ec-primary: #e8edf4;
    --ec-primary-hover: #ffffff;
    --ec-primary-text: #0f1621;
    --ec-d-bg: rgba(14,165,233,.09); --ec-d-border: rgba(56,189,248,.18); --ec-d-text: #79c5eb;
    --ec-n-bg: rgba(139,92,246,.085); --ec-n-border: rgba(167,139,250,.18); --ec-n-text: #b3a0ed;
    --ec-1-bg: rgba(16,185,129,.09); --ec-1-border: rgba(52,211,153,.20); --ec-1-text: #78d6ad;
    --ec-4-bg: rgba(245,158,11,.085); --ec-4-border: rgba(251,191,36,.18); --ec-4-text: #dfb45f;
    --ec-off-bg: rgba(239,68,68,.09); --ec-off-border: rgba(248,113,113,.20); --ec-off-text: #f19a9a;
    color-scheme: dark;
  }
  .ec-page { background: var(--ec-page); color: var(--ec-text); }
  .ec-vars .ec-badge { border: 1px solid var(--ec-border); background: var(--ec-panel); color: var(--ec-dim); }
  .ec-vars .ec-badge[data-code="D"] { background: var(--ec-d-bg); border-color: var(--ec-d-border); color: var(--ec-d-text); }
  .ec-vars .ec-badge[data-code="N"] { background: var(--ec-n-bg); border-color: var(--ec-n-border); color: var(--ec-n-text); }
  .ec-vars .ec-badge[data-code="1"] { background: var(--ec-1-bg); border-color: var(--ec-1-border); color: var(--ec-1-text); }
  .ec-vars .ec-badge[data-code="4"] { background: var(--ec-4-bg); border-color: var(--ec-4-border); color: var(--ec-4-text); }
  .ec-vars .ec-badge[data-code="OFF"] { background: var(--ec-off-bg); border-color: var(--ec-off-border); color: var(--ec-off-text); }
  .ec-vars .ec-badge[data-locked="true"] { background: transparent; border-color: transparent; }
  .ec-vars .ec-badge[data-pending="true"] { box-shadow: 0 0 0 2px var(--ec-pending); }
  .ec-vars button:not(:disabled), .ec-vars select:not(:disabled) { cursor: pointer; }
  .ec-vars button:disabled { cursor: not-allowed; }
`;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function badgeCode(value: string): string | undefined {
  return SHIFT_OPTIONS.includes(value as ScheduleCode) ? value : undefined;
}

function isMasterEffective(master: ShiftMasterRow | undefined, monthEnd: Date): boolean {
  if (!master) return false;
  if (!master.effective_from) return true;
  const from = new Date(master.effective_from);
  return Number.isNaN(from.getTime()) || from <= monthEnd;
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
  const monthEnd = useMemo(() => new Date(year, month, 0, 23, 59, 59), [year, month]);
  const monthLabel = now.toLocaleString(isCn ? "zh-CN" : "en-US", {
    month: "long",
    year: "numeric",
  });

  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [scheduleMap, setScheduleMap] = useState<
    Record<string, { type: string; isManual: boolean }>
  >({});
  const [masters, setMasters] = useState<ShiftMasterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [pending, setPending] = useState<Record<string, PendingChange>>({});
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [empRes, schRes, masterRes] = await Promise.all([
          fetch("/api/organization/employees?limit=200", { cache: "no-store" }),
          fetch(
            `/api/organization/shift-management/schedules?year=${year}&month=${month}&_=${Date.now()}`,
            { cache: "no-store" },
          ),
          fetch("/api/organization/shift-management/master", { cache: "no-store" }),
        ]);
        const empJson = (await empRes.json()) as { data?: EmployeeRow[] };
        const schJson = (await schRes.json()) as { data?: ScheduleRow[] };
        const masterJson = (await masterRes.json()) as { data?: ShiftMasterRow[] };
        if (cancelled) return;

        setEmployees(
          (empJson.data ?? []).filter(
            (e) =>
              e.employee_no &&
              e.employee_no !== "SUPERADMIN" &&
              e.employment_status === "Active" &&
              (e.include_in_schedule === undefined ||
                e.include_in_schedule === null ||
                e.include_in_schedule === true ||
                e.include_in_schedule === 1 ||
                e.include_in_schedule === "1"),
          ),
        );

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
        setMasters(masterJson.data ?? []);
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
    void load();
    return () => {
      cancelled = true;
    };
  }, [year, month, reloadKey, toastError]);

  // Close the popover on outside click, Escape, scroll (any container) or resize.
  useEffect(() => {
    if (!popover) return;

    function onMouseDown(event: MouseEvent) {
      const target = event.target as Element | null;
      if (target && popoverRef.current?.contains(target)) return;
      // Enabled cell buttons toggle the popover themselves in their onClick.
      if (target?.closest?.("[data-cell-btn]:not(:disabled)")) return;
      setPopover(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPopover(null);
    }
    function onScroll(event: Event) {
      const target = event.target as Node | null;
      if (target && popoverRef.current?.contains(target)) return;
      setPopover(null);
    }
    function onResize() {
      setPopover(null);
    }

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [popover]);

  const divisionOf = (e: EmployeeRow) =>
    (
      (isCn
        ? e.division_name_cn || e.division_name_en
        : e.division_name_en || e.division_name_cn) ?? ""
    ).trim();

  const divisions = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      const d = ((isCn
        ? e.division_name_cn || e.division_name_en
        : e.division_name_en || e.division_name_cn) ?? "").trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort();
  }, [employees, isCn]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (divisionFilter !== "all") {
        const d = ((isCn
          ? e.division_name_cn || e.division_name_en
          : e.division_name_en || e.division_name_cn) ?? "").trim();
        if (d !== divisionFilter) return false;
      }
      if (!q) return true;
      return (
        e.employee_no.toLowerCase().includes(q) ||
        (e.name_en ?? "").toLowerCase().includes(q) ||
        (e.name_cn ?? "").toLowerCase().includes(q)
      );
    });
  }, [employees, divisionFilter, search, isCn]);

  const legend = useMemo<LegendItem[]>(() => {
    const byCode = new Map(masters.map((m) => [m.shift_code, m]));
    const range = (m: ShiftMasterRow | undefined) =>
      m?.start_time && m?.end_time ? `${m.start_time}–${m.end_time}` : "–";
    const items: LegendItem[] = (["D", "N", "1", "4"] as const).map((code) => ({
      code,
      label: range(byCode.get(MASTER_CODE_BY_SCHEDULE[code])),
    }));
    const saturday = byCode.get("4S");
    if (isMasterEffective(saturday, monthEnd)) {
      const four = items.find((item) => item.code === "4");
      if (four) {
        four.label = `${four.label} · ${isCn ? "周六" : "Sat"} ${range(saturday)}`;
      }
    }
    items.push({ code: "OFF", label: isCn ? "休息" : "Day off" });
    return items;
  }, [masters, monthEnd, isCn]);

  const employeeNameByNo = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of employees) {
      m.set(
        e.employee_no,
        isCn ? e.name_cn || e.name_en || e.employee_no : e.name_en || e.name_cn || e.employee_no,
      );
    }
    return m;
  }, [employees, isCn]);

  const pendingList = useMemo(() => Object.values(pending), [pending]);

  const days = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        return {
          day,
          date: `${year}-${pad2(month)}-${pad2(day)}`,
          weekday: new Date(year, month - 1, day).getDay(),
          isLocked: day <= todayDay,
          isToday: day === todayDay,
        };
      }),
    [daysInMonth, year, month, todayDay],
  );

  function openPopover(event: React.MouseEvent<HTMLButtonElement>, employeeNo: string, date: string) {
    const rect = event.currentTarget.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom;
    const above =
      spaceBelow < POPOVER_HEIGHT_ESTIMATE + POPOVER_GAP * 2 &&
      rect.top > POPOVER_HEIGHT_ESTIMATE + POPOVER_GAP * 2;
    const top = above ? rect.top - POPOVER_GAP : rect.bottom + POPOVER_GAP;
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - POPOVER_WIDTH / 2, 8),
      viewportW - POPOVER_WIDTH - 8,
    );

    setPopover((prev) =>
      prev && prev.employeeNo === employeeNo && prev.date === date
        ? null
        : { employeeNo, date, top, left, above },
    );
  }

  function applyCellValue(employeeNo: string, date: string, newValue: ScheduleCode | null) {
    const key = `${employeeNo}|${date}`;
    const existing = scheduleMap[key]?.type ?? "";
    setPending((prev) => {
      const next = { ...prev };
      if (newValue !== null && newValue === existing) {
        delete next[key];
      } else {
        next[key] = { employeeNo, date, oldValue: existing || "-", newValue };
      }
      return next;
    });
    setPopover(null);
  }

  function revertCell(employeeNo: string, date: string) {
    setPending((prev) => {
      const next = { ...prev };
      delete next[`${employeeNo}|${date}`];
      return next;
    });
    setPopover(null);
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
      setLoading(true);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toastError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  }

  const cardClass =
    "rounded-2xl border border-[var(--ec-border)] bg-[var(--ec-card)] shadow-[0_1px_2px_rgba(15,23,42,0.03)]";
  const secondaryButtonClass =
    "inline-flex h-8 items-center justify-center rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel)] px-3 text-[11px] font-semibold text-[var(--ec-text)] transition hover:border-[var(--ec-dim)] hover:bg-[var(--ec-panel-strong)] disabled:opacity-45";
  const primaryButtonClass =
    "inline-flex h-8 items-center justify-center rounded-md bg-[var(--ec-primary)] px-3 text-[11px] font-semibold text-[var(--ec-primary-text)] transition hover:bg-[var(--ec-primary-hover)] disabled:opacity-45";

  // Data for the open popover (rendered outside the table, see portal below).
  const popoverKey = popover ? `${popover.employeeNo}|${popover.date}` : null;
  const popoverBase = popoverKey ? scheduleMap[popoverKey] : undefined;
  const popoverDraft = popoverKey ? pending[popoverKey] : undefined;
  const popoverName = popover ? employeeNameByNo.get(popover.employeeNo) ?? popover.employeeNo : "";

  return (
    <OrganizationGate allow={(access) => access.canEditCurrentOrganizationShiftSchedule}>
      <AppShell title={isCn ? "编辑当月排班" : "Edit Current Month Schedule"}>
        <div className="ec-vars ec-page min-h-full space-y-4 p-4">
          <style>{PAGE_STYLES}</style>

          <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Link href="/organization/shift" className={secondaryButtonClass}>
                  ← {isCn ? "返回排班" : "Back to Shift"}
                </Link>
                <h1 className="text-sm font-semibold text-[var(--ec-text)]">
                  {isCn ? "编辑当月排班" : "Edit Schedule"} · {monthLabel}
                </h1>
              </div>
              <p className="text-[11px] text-[var(--ec-dim)]">
                {isCn
                  ? "仅可编辑明天至本月底的排班。今天及之前日期已锁定（请假/缺勤请走 Leave/Permission）。"
                  : "Editable from tomorrow until month-end. Today and past dates are locked (use Leave/Permission for past adjustments)."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 items-center rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel)] px-2.5 text-[11px] font-semibold text-[var(--ec-muted)]">
                {isCn ? "未保存更改" : "Unsaved"}: {pendingList.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPending({});
                  setPopover(null);
                }}
                disabled={pendingList.length === 0 || saving}
                className={secondaryButtonClass}
              >
                {isCn ? "取消" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={pendingList.length === 0 || saving}
                className={primaryButtonClass}
              >
                {isCn ? "保存更改" : "Save Changes"}
              </button>
            </div>
          </div>

          <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={isCn ? "部门" : "Division"}
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="h-8 rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel)] px-2.5 text-[11px] font-medium text-[var(--ec-text)] outline-none focus:border-[var(--ec-today-ring)]"
              >
                <option value="all">{isCn ? "所有部门" : "All Divisions"}</option>
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label={isCn ? "搜索" : "Search"}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isCn ? "搜索姓名或工号..." : "Search name or NIK..."}
                className="h-8 w-56 rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel)] px-2.5 text-[11px] text-[var(--ec-text)] outline-none placeholder:text-[var(--ec-dim)] focus:border-[var(--ec-today-ring)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-[var(--ec-muted)]">
              {legend.map((item) => (
                <span key={item.code} className="inline-flex items-center gap-1.5">
                  <span
                    className="ec-badge inline-flex h-5 min-w-8 items-center justify-center rounded px-1.5 text-[10px] font-bold"
                    data-code={item.code}
                  >
                    {item.code}
                  </span>
                  {item.label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="ec-badge inline-flex h-5 min-w-8 items-center justify-center rounded px-1.5 text-[10px] font-bold"
                  data-pending="true"
                >
                  *
                </span>
                {isCn ? "未保存" : "Unsaved"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-5 min-w-8 items-center justify-center rounded border border-[var(--ec-border)] bg-[var(--ec-locked)] px-1.5 text-[10px] text-[var(--ec-dim)]">
                  🔒
                </span>
                {isCn ? "已锁定" : "Locked"}
              </span>
            </div>
          </div>

          <div className={`${cardClass} overflow-x-auto`}>
            {loading ? (
              <div className="p-8 text-center text-[11px] text-[var(--ec-dim)]">
                {isCn ? "加载中..." : "Loading..."}
              </div>
            ) : (
              <table className="w-max min-w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--ec-border)] bg-[var(--ec-head)]">
                    <th className="sticky left-0 z-20 min-w-52 border-r border-[var(--ec-border)] bg-[var(--ec-head)] px-3 py-2 text-left font-semibold text-[var(--ec-text)]">
                      {isCn ? "员工" : "Employee"} ({filteredEmployees.length})
                    </th>
                    {days.map((d) => (
                      <th
                        key={d.date}
                        className={`min-w-12 border-r border-[var(--ec-border)] px-1.5 py-2 text-center font-semibold ${
                          d.isToday
                            ? "bg-[var(--ec-today)] text-[var(--ec-text)] shadow-[inset_0_0_0_1px_var(--ec-today-ring)]"
                            : d.isLocked
                              ? "bg-[var(--ec-locked)] text-[var(--ec-dim)]"
                              : "text-[var(--ec-text)]"
                        }`}
                      >
                        <div>{d.day}</div>
                        <div className="text-[9px] font-normal text-[var(--ec-dim)]">
                          {isCn ? WEEKDAY_CN[d.weekday] : WEEKDAY_EN[d.weekday]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((emp) => {
                    const displayName = employeeNameByNo.get(emp.employee_no) ?? emp.employee_no;
                    const division = divisionOf(emp);
                    return (
                      <tr key={emp.employee_no} className="border-b border-[var(--ec-border)]">
                        <td className="sticky left-0 z-10 border-r border-[var(--ec-border)] bg-[var(--ec-card)] px-3 py-1.5">
                          <div className="truncate font-semibold text-[var(--ec-text)]">{displayName}</div>
                          <div className="text-[10px] text-[var(--ec-dim)]">
                            {emp.employee_no}
                            {division ? ` · ${division}` : ""}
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
                            popover?.employeeNo === emp.employee_no && popover?.date === d.date;

                          return (
                            <td
                              key={d.date}
                              className={`border-r border-[var(--ec-border)] p-1 text-center ${
                                d.isToday
                                  ? "bg-[var(--ec-today)]"
                                  : d.isLocked
                                    ? "bg-[var(--ec-locked)]"
                                    : ""
                              }`}
                            >
                              <button
                                type="button"
                                data-cell-btn
                                disabled={d.isLocked}
                                aria-label={`${displayName} ${d.date}: ${shown}`}
                                aria-expanded={isOpen}
                                onClick={(event) => openPopover(event, emp.employee_no, d.date)}
                                className={`ec-badge inline-flex h-7 w-10 items-center justify-center rounded text-[11px] font-bold transition hover:brightness-110 disabled:hover:brightness-100 ${
                                  isOpen ? "ring-2 ring-[var(--ec-today-ring)]" : ""
                                }`}
                                data-code={badgeCode(shown)}
                                data-locked={d.isLocked ? "true" : undefined}
                                data-pending={draft ? "true" : undefined}
                              >
                                {shown}
                                {draft ? "*" : ""}
                              </button>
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

          {popover &&
            typeof document !== "undefined" &&
            createPortal(
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={`${popoverName} ${popover.date}`}
                className="ec-vars fixed z-50 rounded-lg border border-[var(--ec-border)] bg-[var(--ec-card)] p-2 text-left text-[11px] shadow-lg"
                style={{
                  top: popover.top,
                  left: popover.left,
                  width: POPOVER_WIDTH,
                  transform: popover.above ? "translateY(-100%)" : undefined,
                }}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] font-semibold text-[var(--ec-muted)]">
                    {popoverName} · {popover.date}
                  </span>
                  <button
                    type="button"
                    aria-label={isCn ? "关闭" : "Close"}
                    onClick={() => setPopover(null)}
                    className="text-[var(--ec-dim)] hover:text-[var(--ec-text)]"
                  >
                    ✕
                  </button>
                </div>
                <div className="mb-1.5 text-[10px] text-[var(--ec-dim)]">
                  {isCn ? "当前" : "Current"}:{" "}
                  {popoverDraft
                    ? popoverDraft.newValue === null
                      ? isCn
                        ? "恢复生成"
                        : "Clear manual"
                      : popoverDraft.newValue
                    : popoverBase?.type || "-"}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {SHIFT_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => applyCellValue(popover.employeeNo, popover.date, opt)}
                      className="ec-badge rounded py-1 text-[10px] font-bold hover:brightness-110"
                      data-code={opt}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {(popoverDraft || popoverBase?.isManual) && (
                  <div className="mt-1.5 flex gap-1">
                    {popoverDraft && (
                      <button
                        type="button"
                        onClick={() => revertCell(popover.employeeNo, popover.date)}
                        className="flex-1 rounded border border-[var(--ec-border)] py-1 text-[10px] font-medium text-[var(--ec-muted)] hover:bg-[var(--ec-panel-strong)]"
                      >
                        {isCn ? "撤销" : "Undo"}
                      </button>
                    )}
                    {popoverBase?.isManual && (
                      <button
                        type="button"
                        onClick={() => applyCellValue(popover.employeeNo, popover.date, null)}
                        className="ec-badge flex-1 rounded py-1 text-[10px] font-medium"
                        data-code="OFF"
                      >
                        {isCn ? "恢复生成" : "Clear manual"}
                      </button>
                    )}
                  </div>
                )}
              </div>,
              document.body,
            )}

          {confirmOpen && (
            <div className="ec-vars fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className={`${cardClass} w-full max-w-lg p-5 shadow-xl`}>
                <h2 className="text-sm font-semibold text-[var(--ec-text)]">
                  {isCn ? "确认保存排班更改" : "Confirm Schedule Changes"} ({pendingList.length})
                </h2>
                <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-[var(--ec-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="bg-[var(--ec-head)] text-[var(--ec-muted)]">
                      <tr>
                        <th className="px-2.5 py-1.5 text-left font-semibold">{isCn ? "员工" : "Employee"}</th>
                        <th className="px-2.5 py-1.5 text-left font-semibold">{isCn ? "日期" : "Date"}</th>
                        <th className="px-2.5 py-1.5 text-left font-semibold">{isCn ? "变更" : "Change"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingList.map((item) => (
                        <tr key={`${item.employeeNo}|${item.date}`} className="border-t border-[var(--ec-border)]">
                          <td className="px-2.5 py-1.5">
                            {employeeNameByNo.get(item.employeeNo) ?? item.employeeNo}
                          </td>
                          <td className="px-2.5 py-1.5">{item.date}</td>
                          <td className="px-2.5 py-1.5 font-semibold">
                            {item.oldValue} →{" "}
                            {item.newValue === null ? (isCn ? "清除手动" : "Clear manual") : item.newValue}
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
                    className={secondaryButtonClass}
                  >
                    {isCn ? "返回" : "Back"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmSave()}
                    disabled={saving}
                    className={primaryButtonClass}
                  >
                    {saving ? (isCn ? "保存中..." : "Saving...") : isCn ? "确认保存" : "Confirm Save"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppShell>
    </OrganizationGate>
  );
}

export default function EditCurrentSchedulePage() {
  return <EditCurrentScheduleView />;
}
