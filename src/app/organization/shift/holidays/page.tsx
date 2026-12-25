"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Pencil, Trash2, Upload } from "lucide-react";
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

const cardClass = "rounded-xl border border-border bg-surface shadow-sm";
const inputClass =
  "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const primaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";
const editButtonClass =
  "inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-text hover:bg-surface-hover disabled:opacity-50";
const dangerButtonClass =
  "inline-flex items-center gap-1 rounded-lg border border-danger/35 px-2.5 py-1 text-[11px] font-semibold text-danger hover:bg-danger/10 disabled:opacity-50";

function HolidayView() {
  const { t } = useLang();
  // Only holiday managers can add/edit/delete/import. Everyone with shift view can read.
  const { canManageOrganizationShiftHoliday: canManage } = useRoleAccess();
  const { success: toastSuccess, error: toastError } = useToast();
  const isCn = t.safety.management === "安全管理";

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [rows, setRows] = useState<HolidayRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  // Key of the last successful/failed load. Loading = key differs from current request.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameCn, setNameCn] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const requestKey = `${year}|${reloadKey}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`${API}?year=${year}`, { cache: "no-store" });
        const payload = (await response.json()) as {
          success?: boolean;
          data?: HolidayRow[];
          error?: string;
        };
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

  function resetForm() {
    setEditingDate(null);
    setDate("");
    setNameEn("");
    setNameCn("");
  }

  function startEdit(row: HolidayRow) {
    const dateOnly = row.holiday_date.slice(0, 10);
    setEditingDate(dateOnly);
    setDate(dateOnly);
    setNameEn(row.name_en ?? "");
    setNameCn(row.name_cn ?? "");
  }

  async function handleSave(event: React.FormEvent) {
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
        body: JSON.stringify({
          date,
          previousDate: editingDate ?? undefined,
          nameEn: nameEn.trim(),
          nameCn: nameCn.trim(),
        }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to save holiday.");
      }
      toastSuccess(
        editingDate
          ? isCn
            ? "节假日已更新。"
            : "Holiday updated."
          : isCn
            ? "节假日已保存。"
            : "Holiday saved.",
      );
      const savedYear = Number(date.slice(0, 4));
      resetForm();
      if (savedYear && savedYear !== year) {
        setYear(savedYear);
      } else {
        setReloadKey((key) => key + 1);
      }
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to save holiday.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row: HolidayRow) {
    if (!canManage || busy) return;
    const dateOnly = row.holiday_date.slice(0, 10);
    const confirmed = window.confirm(
      isCn ? `删除 ${dateOnly} 的节假日？` : `Delete holiday on ${dateOnly}?`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const response = await fetch(`${API}?date=${encodeURIComponent(dateOnly)}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to delete holiday.");
      }
      if (editingDate === dateOnly) resetForm();
      toastSuccess(isCn ? "已删除。" : "Holiday deleted.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to delete holiday.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !canManage || busy) return;

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(`${API}/import`, {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        success?: boolean;
        imported?: number;
        errors?: string[];
        error?: string;
      };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to import holidays.");
      }
      const count = payload.imported ?? 0;
      const skipped = payload.errors?.length ?? 0;
      toastSuccess(
        isCn
          ? `已导入 ${count} 条节假日${skipped ? `（跳过 ${skipped} 行）` : ""}。`
          : `Imported ${count} holidays${skipped ? ` (${skipped} rows skipped)` : ""}.`,
      );
      setReloadKey((key) => key + 1);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to import holidays.");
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
                <h1 className="text-sm font-semibold text-text">
                  {isCn ? "国家法定节假日" : "National Holidays"}
                </h1>
              </div>
              <p className="text-[11px] text-text-muted">
                {isCn
                  ? "节假日会影响排班生成（Fixed 员工当天 OFF）、日常考勤（红色标记与 2 倍工时）以及排班日历。"
                  : "Holidays drive schedule generation (Fixed staff are OFF), daily attendance (red marker and 2x hours) and the shift calendar."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <>
                  <a
                    href={`${API}/template`}
                    download="national_holidays_template.xlsx"
                    className={secondaryButtonClass}
                  >
                    <Download size={13} />
                    {isCn ? "下载模板" : "Download Template"}
                  </a>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className={secondaryButtonClass}
                  >
                    <Upload size={13} />
                    {isCn ? "导入 Excel" : "Import"}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(event) => void handleImportFile(event)}
                  />
                </>
              )}
              <label className="flex items-center gap-2 text-xs text-text-muted">
                {isCn ? "年份" : "Year"}
                <input
                  type="number"
                  className={`${inputClass} w-24`}
                  value={year}
                  onChange={(event) =>
                    setYear(Number(event.target.value) || new Date().getFullYear())
                  }
                />
              </label>
            </div>
          </div>

          {canManage && (
            <form
              onSubmit={handleSave}
              className={`${cardClass} grid gap-3 p-4 md:grid-cols-[160px_1fr_1fr_auto] md:items-end`}
            >
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                {isCn ? "日期" : "Date"}
                <input
                  type="date"
                  className={inputClass}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                {isCn ? "名称 (英文)" : "Name (EN)"}
                <input
                  className={inputClass}
                  value={nameEn}
                  onChange={(event) => setNameEn(event.target.value)}
                  placeholder="New Year's Day"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                {isCn ? "名称 (中文)" : "Name (CN)"}
                <input
                  className={inputClass}
                  value={nameCn}
                  onChange={(event) => setNameCn(event.target.value)}
                  placeholder="元旦"
                />
              </label>
              <div className="flex items-center gap-2">
                {editingDate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={resetForm}
                    className={secondaryButtonClass}
                  >
                    {isCn ? "取消" : "Cancel"}
                  </button>
                )}
                <button type="submit" disabled={busy} className={primaryButtonClass}>
                  {editingDate ? (isCn ? "更新" : "Update") : isCn ? "保存" : "Save"}
                </button>
              </div>
            </form>
          )}

          <div className={`${cardClass} overflow-hidden`}>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-bg text-[11px] uppercase tracking-wide text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "日期" : "Date"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "星期" : "Weekday"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "名称 (英文)" : "Name (EN)"}</th>
                  <th className="px-4 py-2.5 font-semibold">{isCn ? "名称 (中文)" : "Name (CN)"}</th>
                  {canManage && (
                    <th className="px-4 py-2.5 text-right font-semibold">
                      {isCn ? "操作" : "Action"}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-4 py-6 text-center text-text-dim">
                      {isCn ? "加载中..." : "Loading..."}
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-4 py-6 text-center text-text-dim">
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
                    const isEditing = editingDate === dateOnly;
                    return (
                      <tr
                        key={row.id}
                        className={
                          isEditing
                            ? "bg-accent/5 text-text"
                            : "text-text hover:bg-surface-hover/50"
                        }
                      >
                        <td className="px-4 py-2.5 font-semibold text-danger">{dateOnly}</td>
                        <td className="px-4 py-2.5 text-text-muted">{weekday}</td>
                        <td className="px-4 py-2.5">{row.name_en ?? "—"}</td>
                        <td className="px-4 py-2.5">{row.name_cn ?? "—"}</td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => startEdit(row)}
                                className={editButtonClass}
                              >
                                <Pencil size={11} />
                                {isCn ? "编辑" : "Edit"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDelete(row)}
                                className={dangerButtonClass}
                              >
                                <Trash2 size={11} />
                                {isCn ? "删除" : "Delete"}
                              </button>
                            </div>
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
