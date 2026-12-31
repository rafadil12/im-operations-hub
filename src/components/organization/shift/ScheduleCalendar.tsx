"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Info, Lock } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { handleGuestForbiddenResponse } from "@/lib/apiClient";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ShiftChip,
  ShiftPanel,
  fieldClass,
  ghostButton,
  primaryButton,
  secondaryButton,
  shiftLabel,
  tr,
  type ShiftKind,
  type ShiftLanguage,
} from "@/components/organization/shift/ShiftUi";

const API_BASE = "/api/organization/shift-management";

export type ScheduleCalendarShift = {
  shift_code: string;
  start_time: string;
  end_time: string;
};

export type ScheduleCalendarEmployee = {
  employeeNo: string;
  name: string;
  nameCn?: string;
  division: string;
  divisionCn?: string;
};

export type ScheduleCalendarRow = {
  employee_no: string;
  schedule_date: string;
  schedule_type: ShiftKind;
  rotation_rule_id?: number | null;
};

export type ScheduleCalendarOffDay = {
  id: string;
  employeeId: string;
  date: string;
  fixed: boolean;
};

type ShiftChange = {
  id: number;
  employee_no: string;
  change_date: string;
  from_shift: "D/S" | "N/S";
  to_shift: "D/S" | "N/S";
  off_date: string | null;
};

type DraftValue = "D" | "1" | "4" | "OFF" | null;

type PendingLeave =
  | { kind: "person"; employeeNo: string }
  | { kind: "month"; date: Date }
  | { kind: "view" }
  | { kind: "cancel" };

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function calendarCells(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const mondayOffset = firstDay === 0 ? 6 : firstDay - 1;
  const total = daysInMonth(year, month);
  return Array.from({ length: mondayOffset + total }, (_, index) => (index < mondayOffset ? null : index - mondayOffset + 1));
}

function toBoolean(value: unknown) {
  return value === true || value === 1 || value === "1";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const contentType = response.headers.get("content-type") ?? "";
  const raw = await response.text();
  if (!contentType.includes("application/json")) {
    throw new Error(`API ${url} returned ${response.status} ${response.statusText} instead of JSON.`);
  }
  let payload: unknown;
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(`API ${url} returned invalid JSON.`);
  }
  if (!response.ok) {
    if (handleGuestForbiddenResponse(response.status, payload, init?.method)) {
      throw new Error("Not allowed, please login.");
    }
    const error =
      typeof payload === "object" && payload !== null && "error" in payload
        ? String((payload as { error?: unknown }).error ?? "API request failed")
        : "API request failed";
    throw new Error(error);
  }
  return payload as T;
}

function shiftTime(masters: ScheduleCalendarShift[], kind: ShiftKind, language: ShiftLanguage) {
  if (kind === "OFF") return tr(language, "Day off", "休息日");
  const code = kind === "D" ? "D/S" : kind === "N" ? "N/S" : kind;
  const master = masters.find((item) => item.shift_code === code);
  return master ? `${master.start_time.slice(0, 5)}–${master.end_time.slice(0, 5)}` : kind;
}

function employeeName(employee: ScheduleCalendarEmployee | undefined, language: ShiftLanguage, fallback: string) {
  if (!employee) return fallback;
  return language === "cn" ? employee.nameCn || employee.name : employee.name || employee.nameCn || fallback;
}

export function ScheduleCalendar({
  language,
  year,
  month,
  employees,
  scheduleRows,
  scheduleLoaded,
  personalOffDays,
  shiftMasters,
  holidays,
  currentEmployeeNo,
  authLoading,
  canEdit,
  isFixedEmployee,
  viewedEmployeeNo,
  showRestHighlight,
  showRotationHighlight,
  onViewedEmployeeChange,
  onPersonalOffDaysChange,
  onScheduleChanged,
  onMonthChange,
  onPlanningChange,
  monthNav,
  legend,
  highlightToggles,
}: {
  language: ShiftLanguage;
  year: number;
  month: number;
  employees: ScheduleCalendarEmployee[];
  scheduleRows: ScheduleCalendarRow[];
  scheduleLoaded: boolean;
  personalOffDays: ScheduleCalendarOffDay[];
  shiftMasters: ScheduleCalendarShift[];
  holidays: Map<string, { nameEn: string; nameCn: string }>;
  currentEmployeeNo: string | null;
  authLoading: boolean;
  canEdit: boolean;
  isFixedEmployee: (employeeNo: string) => boolean;
  viewedEmployeeNo: string;
  showRestHighlight: boolean;
  showRotationHighlight: boolean;
  onViewedEmployeeChange: (employeeNo: string) => void;
  onPersonalOffDaysChange: (days: ScheduleCalendarOffDay[]) => void;
  onScheduleChanged: () => void;
  onMonthChange: (date: Date) => void;
  onPlanningChange: (planning: boolean) => void;
  monthNav: ReactNode;
  legend: ReactNode;
  highlightToggles: ReactNode;
}) {
  const { error: toastError } = useToast();
  const [planning, setPlanning] = useState(false);
  const [draft, setDraft] = useState<Record<string, DraftValue>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const [changes, setChanges] = useState<ShiftChange[]>([]);

  const monthPrefix = `${year}-${pad(month + 1)}-`;
  const monthName = new Date(year, month, 1).toLocaleString(language === "cn" ? "zh-CN" : "en-US", {
    month: "long",
    year: "numeric",
  });
  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const isFutureMonth = year > today.getFullYear() || (year === today.getFullYear() && month > today.getMonth());
  const nextMonth = new Date(year, month + 1, 1);
  const nextMonthLabel = nextMonth.toLocaleString(language === "cn" ? "zh-CN" : "en-US", { month: "long", year: "numeric" });

  const viewed = employees.find((employee) => employee.employeeNo === viewedEmployeeNo);
  const own = Boolean(currentEmployeeNo) && viewedEmployeeNo === currentEmployeeNo;
  const draftCount = Object.keys(draft).length;

  useEffect(() => {
    onPlanningChange(planning);
  }, [planning, onPlanningChange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new month starts on today or the first day
    setSelectedDate(null);
    setMessage(null);
  }, [year, month]);

  useEffect(() => {
    let cancelled = false;
    fetchJson<{ data?: ShiftChange[] }>(`${API_BASE}/changes?year=${year}&month=${month + 1}`)
      .then((payload) => {
        if (!cancelled) setChanges(payload.data ?? []);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to load shift schedule changes", error);
          setChanges([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [year, month]);

  const monthRows = useMemo(
    () => scheduleRows.filter((row) => String(row.schedule_date).slice(0, 7) === monthPrefix.slice(0, 7)),
    [scheduleRows, monthPrefix],
  );
  // Month navigation updates before the new schedule arrives. Ignore the previous month's rows.
  const scheduleStale = scheduleRows.length > 0 && monthRows.length === 0;

  const rowsByEmployee = useMemo(() => {
    const map = new Map<string, Map<string, ScheduleCalendarRow>>();
    for (const row of monthRows) {
      const date = String(row.schedule_date).slice(0, 10);
      const bucket = map.get(row.employee_no) ?? new Map<string, ScheduleCalendarRow>();
      bucket.set(date, row);
      map.set(row.employee_no, bucket);
    }
    return map;
  }, [monthRows]);

  const viewedRows = rowsByEmployee.get(viewedEmployeeNo);
  const monthGenerated = monthRows.length > 0;
  const personScheduled = Boolean(viewedRows && viewedRows.size > 0);

  const offByEmployeeDate = useMemo(() => {
    const map = new Map<string, ScheduleCalendarOffDay>();
    for (const item of personalOffDays) map.set(`${item.employeeId}|${item.date}`, item);
    return map;
  }, [personalOffDays]);

  const changeByDate = useMemo(() => {
    const map = new Map<string, ShiftChange>();
    for (const item of changes) {
      if (item.employee_no === viewedEmployeeNo) map.set(String(item.change_date).slice(0, 10), item);
    }
    return map;
  }, [changes, viewedEmployeeNo]);

  const rotationOffDates = useMemo(() => {
    const set = new Set<string>();
    for (const item of changes) {
      if (item.employee_no === viewedEmployeeNo && item.off_date) set.add(String(item.off_date).slice(0, 10));
    }
    return set;
  }, [changes, viewedEmployeeNo]);

  function personalValue(date: string): DraftValue {
    const row = viewedRows?.get(date);
    if (row && row.rotation_rule_id == null && (row.schedule_type === "1" || row.schedule_type === "4" || row.schedule_type === "OFF" || row.schedule_type === "D")) {
      return row.schedule_type;
    }
    if (offByEmployeeDate.get(`${viewedEmployeeNo}|${date}`)) return "OFF";
    return null;
  }

  function lockReason(date: string): string | null {
    if (rotationOffDates.has(date) || offByEmployeeDate.get(`${viewedEmployeeNo}|${date}`)?.fixed) {
      return tr(language, "This day off is locked.", "该休息日已锁定。");
    }
    if (changeByDate.get(date)?.to_shift === "N/S") {
      return tr(language, "Night rotation day. This date is locked.", "夜班轮班日，该日期已锁定。");
    }
    return null;
  }

  function shownShift(date: string): ShiftKind | null {
    if (planning && own && Object.prototype.hasOwnProperty.call(draft, date)) {
      const value = draft[date];
      if (value) return value;
      const row = viewedRows?.get(date);
      // Auto removes the personal choice. The generated shift returns after the next generate,
      // so show the current row until then.
      return row?.schedule_type ?? null;
    }
    return viewedRows?.get(date)?.schedule_type ?? null;
  }

  function choose(date: string, value: DraftValue) {
    if (!planning || !own || !isFutureMonth || saving) return;
    if (lockReason(date)) return;
    const change = changeByDate.get(date);
    if (change?.to_shift === "D/S" && value !== null && value !== "OFF") return;
    if (value === "D" && !(holidays.has(date) && isFixedEmployee(viewedEmployeeNo))) return;
    const base = personalValue(date);
    setDraft((current) => {
      const next = { ...current };
      if (value === base) delete next[date];
      else next[date] = value;
      return next;
    });
    setMessage(null);
  }

  function requestLeave(action: PendingLeave) {
    if (draftCount > 0) setPendingLeave(action);
    else applyLeave(action);
  }

  function applyLeave(action: PendingLeave) {
    setDraft({});
    setPlanning(false);
    setPendingLeave(null);
    if (action.kind === "person") onViewedEmployeeChange(action.employeeNo);
    if (action.kind === "month") onMonthChange(action.date);
    if (action.kind === "view") onPlanningChange(false);
  }

  async function savePlan() {
    if (!own || !currentEmployeeNo || !isFutureMonth || saving || draftCount === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      let nextOffDays = [...personalOffDays];
      for (const [date, desired] of Object.entries(draft)) {
        if (lockReason(date)) continue;
        const row = viewedRows?.get(date);
        const manual = row && row.rotation_rule_id == null ? row : null;
        const off = offByEmployeeDate.get(`${currentEmployeeNo}|${date}`);

        if (desired === "1" || desired === "4" || desired === "D") {
          if (off && !off.fixed) {
            await fetchJson(`${API_BASE}/off-days`, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
            });
            nextOffDays = nextOffDays.filter((item) => item.id !== off.id);
          }
          await fetchJson(`${API_BASE}/schedules`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeNo: currentEmployeeNo, date, scheduleType: desired }),
          });
          continue;
        }

        if (desired === "OFF") {
          if (manual && manual.schedule_type !== "OFF") {
            await fetchJson(`${API_BASE}/schedules`, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
            });
          }
          if (!off) {
            const payload = await fetchJson<{ data?: Array<{ id: number; employee_no: string; off_date: string; is_fixed: number | boolean }> }>(
              `${API_BASE}/off-days`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ employeeNo: currentEmployeeNo, dates: [date], fixed: true }),
              },
            );
            const saved = (payload.data ?? []).find((item) => String(item.off_date).slice(0, 10) === date);
            if (saved) {
              nextOffDays = [
                ...nextOffDays.filter((item) => !(item.employeeId === currentEmployeeNo && item.date === date)),
                { id: String(saved.id), employeeId: saved.employee_no, date, fixed: toBoolean(saved.is_fixed) },
              ];
            }
          }
          continue;
        }

        if (manual) {
          await fetchJson(`${API_BASE}/schedules`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
          });
        }
        if (off && !off.fixed) {
          await fetchJson(`${API_BASE}/off-days`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
          });
          nextOffDays = nextOffDays.filter((item) => item.id !== off.id);
        }
      }
      onPersonalOffDaysChange(nextOffDays);
      setDraft({});
      setPlanning(false);
      onScheduleChanged();
      setMessage(tr(language, "Schedule changes saved.", "排班更改已保存。"));
    } catch (error) {
      const text = error instanceof Error ? error.message : "Failed to save schedule changes.";
      toastError(text);
      setMessage(text);
    } finally {
      setSaving(false);
    }
  }

  async function clearMonth() {
    if (!own || !currentEmployeeNo || !isFutureMonth || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const dates = new Set<string>();
      for (const item of personalOffDays) {
        if (item.employeeId === currentEmployeeNo && item.date.startsWith(monthPrefix)) dates.add(item.date);
      }
      for (const [date, row] of viewedRows ?? []) {
        if (row.rotation_rule_id == null) dates.add(date);
      }
      let nextOffDays = [...personalOffDays];
      for (const date of dates) {
        if (rotationOffDates.has(date)) continue;
        const row = viewedRows?.get(date);
        if (row && row.rotation_rule_id == null) {
          await fetchJson(`${API_BASE}/schedules`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
          });
        }
        const off = nextOffDays.find((item) => item.employeeId === currentEmployeeNo && item.date === date);
        if (off) {
          await fetchJson(`${API_BASE}/off-days`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeNo: currentEmployeeNo, date }),
          });
          nextOffDays = nextOffDays.filter((item) => item.id !== off.id);
        }
      }
      onPersonalOffDaysChange(nextOffDays);
      setDraft({});
      setPlanning(false);
      onScheduleChanged();
      setMessage(tr(language, "Manual changes were reset.", "手动更改已重置。"));
    } catch (error) {
      const text = error instanceof Error ? error.message : "Failed to clear the month.";
      toastError(text);
      setMessage(text);
    } finally {
      setSaving(false);
    }
  }

  const cells = calendarCells(year, month);
  const trailing = (7 - (cells.length % 7)) % 7;
  const defaultDay = year === today.getFullYear() && month === today.getMonth() ? today.getDate() : 1;
  const activeDay = selectedDate?.startsWith(monthPrefix) ? Number(selectedDate.slice(8, 10)) : defaultDay;
  const activeKey = dateKey(year, month, activeDay);
  const activeShift = shownShift(activeKey);
  const activePersonal = planning && Object.prototype.hasOwnProperty.call(draft, activeKey) ? draft[activeKey] : personalValue(activeKey);
  const activeLock = lockReason(activeKey);
  const activeChange = changeByDate.get(activeKey);
  const holiday = holidays.get(activeKey);
  const holidayName = (item: { nameEn: string; nameCn: string }) => (language === "cn" ? item.nameCn || item.nameEn : item.nameEn || item.nameCn);
  const canPlan = canEdit && own && Boolean(currentEmployeeNo) && !authLoading;
  const weekdayLabels = language === "cn" ? ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const counts = useMemo(() => {
    const result: Record<ShiftKind, number> = { D: 0, N: 0, "1": 0, "4": 0, OFF: 0 };
    if (!viewedRows) return result;
    for (const row of viewedRows.values()) result[row.schedule_type] += 1;
    return result;
  }, [viewedRows]);

  const sameShift = employees.filter((employee) => {
    if (employee.employeeNo === viewedEmployeeNo || !activeShift) return false;
    return rowsByEmployee.get(employee.employeeNo)?.get(activeKey)?.schedule_type === activeShift;
  });

  const dayRotation = activeChange?.to_shift === "D/S";
  const choices: { value: DraftValue; kind: ShiftKind; label: string; detail: string }[] = dayRotation
    ? [
        { value: null, kind: "D", label: shiftLabel("D", language), detail: tr(language, "Keep rotation day shift", "保持轮班白班") },
        { value: "OFF", kind: "OFF", label: shiftLabel("OFF", language), detail: shiftTime(shiftMasters, "OFF", language) },
      ]
    : (["1", "4", "OFF", ...(holiday && isFixedEmployee(viewedEmployeeNo) ? (["D"] as const) : [])] as const).map((value) => ({
        value,
        kind: value,
        label: value === "D" ? tr(language, "Duty", "值班") : shiftLabel(value, language),
        detail: value === "D" ? tr(language, "Holiday duty", "节假日上班") : shiftTime(shiftMasters, value, language),
      }));

  const viewedLabel = employeeName(viewed, language, viewedEmployeeNo);
  const waitingOff =
    !planning &&
    activePersonal === "OFF" &&
    activeShift !== null &&
    activeShift !== "OFF";

  const showCalendar = Boolean(viewedEmployeeNo) && scheduleLoaded && !scheduleStale && monthGenerated && personScheduled;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {monthNav}
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[13px] text-text-muted" htmlFor="schedule-calendar-person">
            {tr(language, "Viewing", "查看")}
          </label>
          <select
            id="schedule-calendar-person"
            value={viewedEmployeeNo}
            disabled={planning}
            onChange={(event) => requestLeave({ kind: "person", employeeNo: event.target.value })}
            className={`${fieldClass} min-w-56 cursor-pointer`}
          >
            <option value="">{tr(language, "Choose employee", "选择员工")}</option>
            {currentEmployeeNo && employees.some((employee) => employee.employeeNo === currentEmployeeNo) ? (
              <option value={currentEmployeeNo}>
                {tr(language, "Me", "我")} · {employeeName(employees.find((employee) => employee.employeeNo === currentEmployeeNo), language, currentEmployeeNo)}
              </option>
            ) : null}
            {employees
              .filter((employee) => employee.employeeNo !== currentEmployeeNo)
              .map((employee) => (
                <option key={employee.employeeNo} value={employee.employeeNo}>
                  {employeeName(employee, language, employee.employeeNo)}
                </option>
              ))}
          </select>
          {viewedEmployeeNo && currentEmployeeNo && viewedEmployeeNo !== currentEmployeeNo ? (
            <button type="button" className={ghostButton} disabled={planning} onClick={() => requestLeave({ kind: "person", employeeNo: currentEmployeeNo })}>
              {tr(language, "Back to my schedule", "返回我的排班")}
            </button>
          ) : null}
          {canPlan && !planning ? (
            <button
              type="button"
              className={primaryButton}
              onClick={() => {
                if (isFutureMonth) {
                  setPlanning(true);
                  setMessage(null);
                  return;
                }
                onMonthChange(nextMonth);
                setPlanning(true);
              }}
            >
              {isFutureMonth
                ? tr(language, "Plan my shifts", "安排我的班次")
                : tr(language, `Plan ${nextMonthLabel}`, `安排${nextMonthLabel}`)}
            </button>
          ) : null}
        </div>
      </div>

      {canEdit && !authLoading && !currentEmployeeNo ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-[13px] text-danger">
          {tr(language, "Current account could not be detected. Please sign in again.", "无法识别当前账户，请重新登录。")}
        </p>
      ) : null}

      {planning ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-4 py-3">
          <p className="text-[13px] font-semibold text-text">
            {tr(language, `Editing your shifts · ${monthName}`, `正在编辑我的班次 · ${monthName}`)}
          </p>
          <p className="text-[13px] text-text-muted">{tr(language, "Choose a date, then pick a shift.", "选择日期，然后选择班次。")}</p>
          <div className="flex-1" />
          <button type="button" className={ghostButton} disabled={saving} onClick={() => requestLeave({ kind: "cancel" })}>
            {tr(language, "Cancel", "取消")}
          </button>
          <button type="button" className={secondaryButton} disabled={saving} onClick={() => setConfirmClear(true)}>
            {tr(language, "Clear month", "清空本月")}
          </button>
          <button type="button" className={primaryButton} disabled={saving || draftCount === 0} onClick={() => void savePlan()}>
            {saving ? tr(language, "Saving...", "保存中...") : `${tr(language, "Save changes", "保存更改")}${draftCount ? ` (${draftCount})` : ""}`}
          </button>
        </div>
      ) : (
        <div aria-hidden="true" className="h-[62px]" />
      )}

      {message ? (
        <p role="status" className="rounded-lg border border-border bg-surface px-4 py-3 text-[13px] text-text">
          {message}
        </p>
      ) : null}

      {!viewedEmployeeNo ? (
        <ShiftPanel className="p-6">
          <p className="text-[13px] font-semibold text-text">{tr(language, "Choose whose schedule to view", "选择要查看的排班")}</p>
          <p className="mt-1 text-[13px] text-text-muted">
            {tr(language, "This account has no schedule of its own.", "该账户没有自己的排班。")}
          </p>
        </ShiftPanel>
      ) : !scheduleLoaded || scheduleStale ? (
        <ShiftPanel className="p-6 text-[13px] text-text-muted">{tr(language, "Loading...", "加载中...")}</ShiftPanel>
      ) : !monthGenerated ? (
        <ShiftPanel className="p-6 text-[13px] text-text-muted">
          {tr(language, `${monthName} has not been generated yet.`, `${monthName}尚未生成排班。`)}
        </ShiftPanel>
      ) : !personScheduled ? (
        <ShiftPanel className="p-6 text-[13px] text-text-muted">
          {tr(language, `${viewedLabel} has no schedule in ${monthName}.`, `${viewedLabel}在${monthName}没有排班。`)}
        </ShiftPanel>
      ) : (
        <>
          <div className="grid items-center gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[13px] font-semibold text-text">
                {own ? tr(language, "My schedule", "我的排班") : tr(language, `${viewedLabel}'s schedule`, `${viewedLabel}的排班`)}
              </p>
              <p className="text-xs text-text-muted">
                {viewedEmployeeNo} · {language === "cn" ? viewed?.divisionCn || viewed?.division : viewed?.division}
              </p>
              <div className="flex-1" />
              {highlightToggles}
            </div>
            <div className="flex flex-nowrap items-center gap-2">
              <p className="shrink-0 text-[13px] font-semibold text-text">
                {tr(language, `${daysInMonth(year, month) - counts.OFF} work days`, `${daysInMonth(year, month) - counts.OFF} 个工作日`)}
              </p>
              {(["D", "N", "1", "4", "OFF"] as ShiftKind[])
                .filter((kind) => counts[kind] > 0)
                .map((kind) => (
                  <ShiftChip key={kind} kind={kind} language={language} label={`${shiftLabel(kind, language)} ${counts[kind]}`} />
                ))}
            </div>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <ShiftPanel className="overflow-hidden">
              <div className="grid grid-cols-7 border-b border-border bg-surface-hover">
                {weekdayLabels.map((label, index) => (
                  <div key={label} className={`px-2 py-2 text-xs font-semibold ${index === 6 && showRestHighlight ? "text-danger" : "text-text-muted"}`}>
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {[...cells, ...Array<null>(trailing).fill(null)].map((day, index) => {
                  const borders = `border-border-subtle ${index % 7 ? "border-l" : ""} ${index >= 7 ? "border-t" : ""}`;
                  if (day === null) return <div key={`empty-${index}`} className={`min-h-24 bg-surface-hover/60 ${borders}`} />;
                  const key = dateKey(year, month, day);
                  const shift = shownShift(key);
                  const personal = planning && Object.prototype.hasOwnProperty.call(draft, key) ? draft[key] : personalValue(key);
                  const changed = planning && Object.prototype.hasOwnProperty.call(draft, key);
                  const locked = planning && Boolean(lockReason(key));
                  const inRotation = showRotationHighlight && (day <= 3 || (day >= 15 && day <= 17));
                  const rest = showRestHighlight && !inRotation && (Boolean(holidays.get(key)) || new Date(year, month, day).getDay() === 0);
                  const waiting = !planning && personal === "OFF" && shift !== null && shift !== "OFF";
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={day === activeDay}
                      onClick={() => setSelectedDate(key)}
                      className={`flex min-h-24 min-w-0 cursor-pointer flex-col items-stretch gap-1 p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:p-2 ${borders} ${
                        day === activeDay ? "bg-accent-soft ring-1 ring-inset ring-accent" : changed ? "bg-accent-soft/70" : inRotation ? "bg-lime-400/25" : rest ? "bg-danger/10" : "hover:bg-surface-hover"
                      } ${locked ? "opacity-60" : ""}`}
                    >
                      <span className="flex items-center gap-1">
                        <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-semibold ${key === todayKey ? "bg-accent text-white" : rest ? "text-danger" : "text-text"}`}>
                          {day}
                        </span>
                        {holidays.get(key) ? <span className="truncate text-[11px] font-medium text-danger">{holidayName(holidays.get(key)!)}</span> : null}
                        <span className="flex-1" />
                        {changed ? <span className="size-2 rounded-full bg-accent" title={tr(language, "Unsaved change", "未保存的更改")} /> : null}
                        {changeByDate.has(key) || rotationOffDates.has(key) ? (
                          <span className="text-[10px] font-semibold text-lime-800 [[data-theme=dark]_&]:text-lime-200">{tr(language, "Rot", "轮")}</span>
                        ) : null}
                      </span>
                      {shift ? <ShiftChip kind={shift} language={language} className="w-full min-w-0" /> : <span className="text-[11px] text-text-muted">—</span>}
                      <span className="flex min-h-4 justify-center">
                        {waiting ? (
                          <span className="text-[10px] font-semibold text-amber-700 [[data-theme=dark]_&]:text-amber-300">{tr(language, "Waiting", "待生成")}</span>
                        ) : personal ? (
                          <span className="text-[10px] font-semibold text-accent">{own ? tr(language, "Yours", "本人") : tr(language, "Own choice", "自选")}</span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </ShiftPanel>

            <ShiftPanel className="space-y-4 p-4 xl:sticky xl:top-4">
              <div>
                <h3 className="text-sm font-semibold text-text">
                  {new Date(year, month, activeDay).toLocaleDateString(language === "cn" ? "zh-CN" : "en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </h3>
                {holiday ? <p className="mt-0.5 text-[13px] text-danger">{holidayName(holiday)}</p> : null}
                {activeChange ? (
                  <p className="mt-0.5 text-[13px] text-lime-800 [[data-theme=dark]_&]:text-lime-200">
                    {tr(language, "Rotation", "轮班")}: {activeChange.from_shift} → {activeChange.to_shift}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-text-muted">{own ? tr(language, "Your shift", "我的班次") : tr(language, "Shift", "班次")}</p>
                {planning && own && isFutureMonth && !activeLock ? (
                  <>
                    {!dayRotation ? (
                      <button
                        type="button"
                        aria-pressed={activePersonal === null}
                        onClick={() => choose(activeKey, null)}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left ${
                          activePersonal === null ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-hover"
                        }`}
                      >
                        <span className="min-w-0 flex-1 text-[13px] text-text">
                          {tr(language, "Auto", "自动")} · {isFixedEmployee(viewedEmployeeNo) ? tr(language, "Follow the fixed template", "跟随固定班模板") : tr(language, "Follow the rotation", "跟随轮班")}
                        </span>
                        {activePersonal === null ? <Check size={15} className="text-accent" aria-hidden="true" /> : null}
                      </button>
                    ) : null}
                    {choices.map((choice) => {
                      const active = activePersonal === choice.value;
                      return (
                        <button
                          key={choice.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => choose(activeKey, choice.value)}
                          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left ${
                            active ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-hover"
                          }`}
                        >
                          <ShiftChip kind={choice.kind} language={language} label={choice.label} className="w-12" />
                          <span className="min-w-0 flex-1 text-[13px] text-text">{choice.detail}</span>
                          {active ? <Check size={15} className="text-accent" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <div className="space-y-2 text-[13px] text-text-muted">
                    {activeShift ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <ShiftChip kind={activeShift} language={language} />
                        <span>{shiftTime(shiftMasters, activeShift, language)}</span>
                        <span className="text-xs font-semibold text-text-muted">
                          {activePersonal ? (own ? tr(language, "Your choice", "本人选择") : tr(language, "Own choice", "自选")) : tr(language, "Auto", "自动")}
                        </span>
                      </div>
                    ) : (
                      <span>{tr(language, "No shift on this date.", "该日期没有班次。")}</span>
                    )}
                    {planning && activeLock ? (
                      <span className="inline-flex items-center gap-1">
                        <Lock size={13} aria-hidden="true" />
                        {activeLock}
                      </span>
                    ) : null}
                    {waitingOff ? (
                      <p className="text-amber-700 [[data-theme=dark]_&]:text-amber-300">
                        {tr(
                          language,
                          "OFF is saved, but the table still shows the previous shift until the schedule is generated again.",
                          "休息已保存，但在重新生成排班前，表格仍显示原来的班次。",
                        )}
                      </p>
                    ) : null}
                    {!planning && own && canEdit ? (
                      <p className="flex items-start gap-1.5">
                        <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                        {isFutureMonth
                          ? tr(language, "View only. Press Plan my shifts to change your choices.", "仅查看。点击“安排我的班次”后才能修改。")
                          : tr(language, `${monthName} is locked. You can plan next month's shifts.`, `${monthName}已锁定。您可以安排下个月的班次。`)}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-border-subtle pt-4">
                <p className="text-xs font-semibold text-text-muted">
                  {activeShift === "OFF"
                    ? tr(language, `Also off (${sameShift.length})`, `同样休息（${sameShift.length}）`)
                    : tr(language, `Same shift (${sameShift.length})`, `相同班次（${sameShift.length}）`)}
                </p>
                {sameShift.length ? (
                  <ul className="space-y-1">
                    {sameShift.map((employee) => (
                      <li key={employee.employeeNo}>
                        <button
                          type="button"
                          disabled={planning}
                          onClick={() => requestLeave({ kind: "person", employeeNo: employee.employeeNo })}
                          className="cursor-pointer text-left text-[13px] text-accent hover:underline disabled:cursor-default disabled:text-text-muted disabled:no-underline"
                        >
                          {employeeName(employee, language, employee.employeeNo)}
                          {employee.employeeNo === currentEmployeeNo ? tr(language, " (you)", "（我）") : ""}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-text-muted">{tr(language, "Nobody else.", "没有其他人。")}</p>
                )}
              </div>
            </ShiftPanel>
          </div>
        </>
      )}

      {!showCalendar ? (
        <div className="flex flex-wrap items-center justify-end gap-2">{highlightToggles}</div>
      ) : null}

      {legend}

      {pendingLeave ? (
        <ConfirmDialog
          title={tr(language, "Unsaved choices", "未保存的选择")}
          message={tr(
            language,
            `You have ${draftCount} unsaved ${draftCount === 1 ? "choice" : "choices"}. Leave without saving?`,
            `有 ${draftCount} 项未保存的选择。不保存并离开吗？`,
          )}
          confirmLabel={tr(language, "Discard", "放弃")}
          onCancel={() => setPendingLeave(null)}
          onConfirm={() => applyLeave(pendingLeave)}
        />
      ) : null}

      {confirmClear ? (
        <ConfirmDialog
          title={tr(language, `Clear ${monthName}?`, `清空${monthName}？`)}
          message={tr(language, "All of your manual entries for this month will be deleted. Rotation days stay unchanged.", "本月所有手动设置将被删除，轮班安排保持不变。")}
          confirmLabel={tr(language, "Clear month", "清空本月")}
          busy={saving}
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            void clearMonth().finally(() => setConfirmClear(false));
          }}
        />
      ) : null}
    </div>
  );
}
