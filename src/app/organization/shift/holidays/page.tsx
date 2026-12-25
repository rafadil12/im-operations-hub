"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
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
  "w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const primaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";
const editButtonClass =
  "inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-text hover:bg-surface-hover disabled:opacity-50";
const dangerButtonClass =
  "inline-flex items-center gap-1 rounded-lg border border-danger/35 px-2.5 py-1 text-[11px] font-semibold text-danger hover:bg-danger/10 disabled:opacity-50";

function HolidayView() {
  const { lang } = useLang();
  // Only holiday managers can add/edit/delete/import. Everyone with shift view can read.
  const { canManageOrganizationShiftHoliday: canManage } = useRoleAccess();
  const { success: toastSuccess, error: toastError } = useToast();
  const isCn = lang === "cn";

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [rows, setRows] = useState<HolidayRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  // Key of the last successful/failed load. Loading = key differs from current request.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameCn, setNameCn] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HolidayRow | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    new Set([...Array.from({ length: 7 }, (_, i) => currentYear - 2 + i), year]),
  ).sort((a, b) => a - b);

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

  function closeModal() {
    setModalOpen(false);
    setEditingDate(null);
    setDate("");
    setNameEn("");
    setNameCn("");
    setModalError(null);
  }

  function openAddModal() {
    setEditingDate(null);
    setDate("");
    setNameEn("");
    setNameCn("");
    setModalError(null);
    setModalOpen(true);
  }

  function openEditModal(row: HolidayRow) {
    const dateOnly = row.holiday_date.slice(0, 10);
    setEditingDate(dateOnly);
    setDate(dateOnly);
    setNameEn(row.name_en ?? "");
    setNameCn(row.name_cn ?? "");
    setModalError(null);
    setModalOpen(true);
  }

  async function handleSave() {
    if (!canManage || busy) return;
    if (!date || !nameEn.trim()) {
      setModalError(isCn ? "请填写日期和英文名称。" : "Date and English name are required.");
      return;
    }

    setBusy(true);
    setModalError(null);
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
      closeModal();
      if (savedYear && savedYear !== year) {
        setYear(savedYear);
      } else {
        setReloadKey((key) => key + 1);
      }
    } catch (error) {
      setModalError(error instanceof Error ? error.message : "Failed to save holiday.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!canManage || busy || !deleteTarget) return;
    const dateOnly = deleteTarget.holiday_date.slice(0, 10);

    setBusy(true);
    try {
      const response = await fetch(`${API}?date=${encodeURIComponent(dateOnly)}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error || "Failed to delete holiday.");
      }
      setDeleteTarget(null);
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
          <div className={`${cardClass} space-y-3 p-4`}>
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <label className="flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-text-muted">
                {isCn ? "年份" : "Year"}
                <select
                  className="w-28 cursor-pointer rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                  value={year}
                  onChange={(event) => setYear(Number(event.target.value))}
                >
                  {yearOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openAddModal}
                    className={primaryButtonClass}
                  >
                    <Plus size={13} />
                    {isCn ? "新增节假日" : "Add Holiday"}
                  </button>
                  <a
                    href={`${API}/template?lang=${lang}`}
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
              </div>
            </div>
          </div>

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
                    return (
                      <tr key={row.id} className="text-text hover:bg-surface-hover/50">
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
                                onClick={() => openEditModal(row)}
                                className={editButtonClass}
                              >
                                <Pencil size={11} />
                                {isCn ? "编辑" : "Edit"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeleteTarget(row)}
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

        {modalOpen && (
          <Modal
            title={
              editingDate
                ? isCn
                  ? "编辑节假日"
                  : "Edit Holiday"
                : isCn
                  ? "新增节假日"
                  : "Add Holiday"
            }
            onClose={closeModal}
            footer={
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={closeModal}
                  className={secondaryButtonClass}
                >
                  {isCn ? "取消" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSave()}
                  className={primaryButtonClass}
                >
                  {editingDate ? (isCn ? "更新" : "Update") : isCn ? "保存" : "Save"}
                </button>
              </>
            }
          >
            <div className="space-y-3">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                <span>
                  {isCn ? "日期" : "Date"} <span className="text-danger">*</span>
                </span>
                <input
                  type="date"
                  className={inputClass}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                <span>
                  {isCn ? "名称 (英文)" : "Name (EN)"} <span className="text-danger">*</span>
                </span>
                <input
                  className={inputClass}
                  value={nameEn}
                  onChange={(event) => setNameEn(event.target.value)}
                  placeholder="New Year's Day"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-text-muted">
                <span>{isCn ? "名称 (中文)" : "Name (CN)"}</span>
                <input
                  className={inputClass}
                  value={nameCn}
                  onChange={(event) => setNameCn(event.target.value)}
                  placeholder="元旦"
                />
              </label>
              {modalError && (
                <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                  {modalError}
                </p>
              )}
            </div>
          </Modal>
        )}

        {deleteTarget && (
          <ConfirmDialog
            title={isCn ? "删除节假日" : "Delete Holiday"}
            message={
              isCn
                ? `确认删除 ${deleteTarget.holiday_date.slice(0, 10)}（${deleteTarget.name_cn || deleteTarget.name_en || ""}）的节假日？`
                : `Delete holiday on ${deleteTarget.holiday_date.slice(0, 10)} (${deleteTarget.name_en || deleteTarget.name_cn || ""})?`
            }
            confirmLabel={isCn ? "删除" : "Delete"}
            confirmTone="danger"
            busy={busy}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={() => void confirmDelete()}
          />
        )}
      </AppShell>
    </OrganizationGate>
  );
}

export default function ShiftHolidaysPage() {
  return <HolidayView />;
}
