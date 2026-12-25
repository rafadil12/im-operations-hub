"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { useLang } from "@/lib/i18n";
import { useToast } from "@/components/ui/ToastProvider";
import { useRoleAccess } from "@/hooks/useRoleAccess";

type HolidayRow = {
  id: number;
  holiday_date: string;
  name_en: string | null;
  name_cn: string | null;
};

const API = "/api/organization/shift-management/holidays";

const cardClass =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900";
const inputClass =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";
const primaryButtonClass =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white";
const secondaryButtonClass =
  "rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800";
const dangerButtonClass =
  "rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:hover:bg-rose-950/40";

function HolidayView() {
  const { t } = useLang();
  // Only holiday managers can add/delete. Everyone with shift view can read.
  const { canManageOrganizationShiftHoliday: canManage } = useRoleAccess();
  const { success: toastSuccess, error: toastError } = useToast();
  const isCn = t.safety.management === "安全管理";

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [rows, setRows] = useState<HolidayRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  // Key of the last successful/failed load. Loading = key differs from current request.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [date, setDate] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameCn, setNameCn] = useState("");

  const requestKey = `${year}|${reloadKey}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`${API}?year=${year}`, { cache: "no-store" });
        const payload = (await response.json()) as { success?: boolean; data?: HolidayRow[]; error?: string };
        if (cancelled) return;
        if (!response.ok || payload.success === false) {
          throw new Error(payload.error || "Failed to load holidays.");
        }
        setRows(payload.data ?? []);
      } catch (error) {
        if (!cancelled) {
          toastError(error instanceof Error ? error.message : "Failed to load holidays.");
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoadedKey(requestKey);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [year, reloadKey, requestKey, toastError]);

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!canManage || busy) return;
    if (!date || !nameEn.trim()) {
      toastError(isCn ? "请填写日期和英文名称。" : "Date and English name are required.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, nameEn: nameEn.trim(), nameCn: nameCn.trim() }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to save holiday.");
      }
      toastSuccess(isCn ? "节假日已保存。" : "Holiday saved.");
      setDate("");
      setNameEn("");
      setNameCn("");
      setYear(Number(date.slice(0, 4)));
      setReloadKey((key) => key + 1);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to save holiday.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row: HolidayRow) {
    if (!canManage || busy) return;
    const confirmed = window.confirm(
      isCn
        ? `删除 ${row.holiday_date.slice(0, 10)} 的节假日？`
        : `Delete holiday on ${row.holiday_date.slice(0, 10)}?`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const response = await fetch(`${API}?date=${encodeURIComponent(row.holiday_date.slice(0, 10))}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to delete holiday.");
      }
      toastSuccess(isCn ? "已删除。" : "Holiday deleted.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to delete holiday.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <OrganizationGate
      allow={(access) => access.canViewOrganizationShift || access.canManageOrganizationShiftHoliday}
    >
      <AppShell title={isCn ? "国家法定节假日" : "National Holidays"}>
        <div className="min-h-full space-y-4 p-4">
          <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Link href="/organization/shift" className={secondaryButtonClass}>
                  ← {isCn ? "返回排班" : "Back to Shift"}
                </Link>
                <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isCn ? "国家法定节假日" : "National Holidays"}
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isCn
                  ? "节假日会影响排班生成（Fixed 员工当天 OFF）、日常考勤（红色标记与 2 倍工时）以及排班日历。"
                  : "Holidays drive schedule generation (Fixed staff are OFF), daily attendance (red marker and 2x hours) and the shift calendar."}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              {isCn ? "年份" : "Year"}
              <input
                type="number"
                className={`${inputClass} w-24`}
                value={year}
                onChange={(event) => setYear(Number(event.target.value) || new Date().getFullYear())}
              />
            </label>
          </div>

          {canManage && (
            <form onSubmit={handleAdd} className={`${cardClass} grid gap-3 p-4 md:grid-cols-[160px_1fr_1fr_auto] md:items-end`}>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {isCn ? "日期" : "Date"}
                <input type="date" className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {isCn ? "名称 (英文)" : "Name (EN)"}
                <input className={inputClass} value={nameEn} onChange={(event) => setNameEn(event.target.value)} placeholder="New Year's Day" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {isCn ? "名称 (中文)" : "Name (CN)"}
                <input className={inputClass} value={nameCn} onChange={(event) => setNameCn(event.target.value)} placeholder="元旦" />
              </label>
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {isCn ? "保存" : "Save"}
              </button>
            </form>
          )}

          <div className={`${cardClass} overflow-hidden`}>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "日期" : "Date"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "星期" : "Weekday"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "名称 (英文)" : "Name (EN)"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "名称 (中文)" : "Name (CN)"}</th>
                  {canManage && <th className="px-4 py-2.5 text-right font-semibold">{isCn ? "操作" : "Action"}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-4 py-6 text-center text-slate-400">
                      {isCn ? "加载中..." : "Loading..."}
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-4 py-6 text-center text-slate-400">
                      {isCn ? "该年份暂无节假日。" : "No holidays for this year."}
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((row) => {
                    const dateOnly = row.holiday_date.slice(0, 10);
                    const weekday = new Date(`${dateOnly}T00:00:00`).toLocaleDateString(
                      isCn ? "zh-CN" : "en-US",
                      { weekday: "short" },
                    );
                    return (
                      <tr key={row.id} className="text-slate-700 dark:text-slate-200">
                        <td className="px-4 py-2.5 font-semibold text-rose-600">{dateOnly}</td>
                        <td className="px-4 py-2.5">{weekday}</td>
                        <td className="px-4 py-2.5">{row.name_en ?? "—"}</td>
                        <td className="px-4 py-2.5">{row.name_cn ?? "—"}</td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(row)}
                              className={dangerButtonClass}
                            >
                              {isCn ? "删除" : "Delete"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      </AppShell>
    </OrganizationGate>
  );
}

export default function ShiftHolidaysPage() {
  return <HolidayView />;
}
