"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, Plus, Trash2, Upload } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/lib/i18n";
import { useToast } from "@/components/ui/ToastProvider";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import {
  ActionMenu,
  SectionHeader,
  ShiftPanel,
  fieldClass,
  primaryButton,
  rowButton,
  secondaryButton,
  tdClass,
  thClass,
} from "./ShiftUi";
type HolidayRow = {
  id: number;
  holiday_date: string;
  name_en: string | null;
  name_cn: string | null;
};

const API = "/api/organization/shift-management/holidays";

const inputClass = `${fieldClass} w-full`;
const primaryButtonClass = primaryButton;
const secondaryButtonClass = secondaryButton;

export function HolidaysPanel() {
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

  const columns = canManage ? 4 : 3;

  return (
    <div className="space-y-4">
      <SectionHeader
        title={isCn ? "国家法定节假日" : "National holidays"}
        description={
          isCn
            ? "固定班员工当天休息。节假日上班在考勤中按 2 倍工时计算。"
            : "Fixed staff are OFF on these days. Holiday work counts 2x in attendance."
        }
        actions={
          canManage ? (
            <>
              <ActionMenu
                label={isCn ? "导入" : "Import"}
                disabled={busy}
                trigger={
                  <>
                    <Upload size={14} />
                    {isCn ? "导入" : "Import"}
                    <ChevronDown size={14} />
                  </>
                }
                items={[
                  {
                    label: isCn ? "下载模板" : "Download template",
                    icon: <Download size={14} />,
                    href: `${API}/template?lang=${lang}`,
                  },
                  {
                    label: isCn ? "上传 Excel" : "Upload Excel",
                    icon: <Upload size={14} />,
                    onSelect: () => fileInputRef.current?.click(),
                  },
                ]}
              />
              <button type="button" disabled={busy} onClick={openAddModal} className={primaryButton}>
                <Plus size={15} />
                {isCn ? "新增节假日" : "Add holiday"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(event) => void handleImportFile(event)}
              />
            </>
          ) : null
        }
      />

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] font-medium text-text-muted">
          {isCn ? "年份" : "Year"}
          <select
            className={`${fieldClass} w-28 cursor-pointer`}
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
        {!loading && rows.length > 0 ? (
          <span className="text-[13px] text-text-muted">
            {isCn ? `共 ${rows.length} 天` : `${rows.length} holidays`}
          </span>
        ) : null}
      </div>

      <ShiftPanel className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left">
          <thead className="border-b border-border bg-surface-hover">
            <tr>
              <th className={thClass}>{isCn ? "日期" : "Date"}</th>
              <th className={thClass}>{isCn ? "名称 (英文)" : "Name (EN)"}</th>
              <th className={thClass}>{isCn ? "名称 (中文)" : "Name (CN)"}</th>
              {canManage && (
                <th className={`${thClass.replace("text-left", "text-right")}`}>
                  <span className="sr-only">{isCn ? "操作" : "Actions"}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {loading && (
              <tr>
                <td colSpan={columns} className="px-4 py-10 text-center text-[13px] text-text-muted">
                  {isCn ? "加载中..." : "Loading..."}
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={columns} className="px-4 py-10 text-center text-[13px] text-text-muted">
                  {isCn ? "该年份暂无节假日。" : "No holidays for this year."}
                </td>
              </tr>
            )}
            {!loading &&
              rows.map((row) => {
                const dateOnly = row.holiday_date.slice(0, 10);
                const formatted = new Date(`${dateOnly}T00:00:00`).toLocaleDateString(
                  isCn ? "zh-CN" : "en-GB",
                  { weekday: "short", day: "numeric", month: "short" },
                );
                return (
                  <tr key={row.id} className="hover:bg-surface-hover/60">
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-danger" title={dateOnly}>
                      {formatted}
                    </td>
                    <td className={tdClass}>{row.name_en ?? "—"}</td>
                    <td className={tdClass}>{row.name_cn ?? "—"}</td>
                    {canManage && (
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" disabled={busy} onClick={() => openEditModal(row)} className={rowButton}>
                            {isCn ? "编辑" : "Edit"}
                          </button>
                          <ActionMenu
                            label={isCn ? "更多操作" : "More actions"}
                            disabled={busy}
                            items={[
                              {
                                label: isCn ? "删除节假日" : "Delete holiday",
                                icon: <Trash2 size={14} />,
                                danger: true,
                                onSelect: () => setDeleteTarget(row),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </ShiftPanel>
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
              <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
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
              <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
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
              <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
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
    </div>
  );
}
