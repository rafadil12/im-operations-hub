"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiGetAbs, apiSendAbs } from "@/lib/apiClient";
import { localizedName, useLang } from "@/lib/i18n";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";

type PositionRow = {
  id: number;
  name_en: string;
  name_cn: string | null;
  division_id: number | null;
  division_name_en: string | null;
  division_name_cn: string | null;
  level: number;
  is_active: number | boolean;
  employee_count: number;
};

type DivisionOption = {
  id: number;
  name_en: string | null;
  name_cn: string | null;
};

type PositionsResponse = {
  data: PositionRow[];
  divisions?: DivisionOption[];
};

type FormState = {
  id: number | null;
  nameEn: string;
  nameCn: string;
  divisionId: number | null;
  level: string;
  isActive: boolean;
};

const EMPTY_FORM: FormState = {
  id: null,
  nameEn: "",
  nameCn: "",
  divisionId: null,
  level: "",
  isActive: true,
};

const inputCls =
  "w-full rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-text-muted";
const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "px-3 py-2 text-xs text-text-muted";

export function PositionsManager() {
  const { t, lang } = useLang();
  const { canManageOrganizationPositions } = useRoleAccess();
  const [rows, setRows] = useState<PositionRow[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteRow, setDeleteRow] = useState<PositionRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGetAbs<PositionsResponse>(
        "/api/organization/positions?include_inactive=1"
      );
      setRows(res.data ?? []);
      setDivisions(res.divisions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setLoading(false);
    }
  }, [t.common.error]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void load();
  }, [load]);

  const closeForm = () => {
    setForm(null);
    setFormError(null);
  };

  const openAdd = () => {
    setFormError(null);
    setNotice(null);
    setForm({ ...EMPTY_FORM });
  };

  const openEdit = (row: PositionRow) => {
    setFormError(null);
    setNotice(null);
    setForm({
      id: row.id,
      nameEn: row.name_en,
      nameCn: row.name_cn ?? "",
      divisionId: row.division_id,
      level: String(row.level),
      isActive: Boolean(row.is_active),
    });
  };

  const submit = async () => {
    if (!form) return;
    setFormError(null);
    if (!form.nameEn.trim()) {
      setFormError(t.userManagement.nameRequired);
      return;
    }
    const level = Number(form.level);
    if (!Number.isInteger(level) || level < 1) {
      setFormError(t.userManagement.levelInvalid);
      return;
    }
    const body = {
      name_en: form.nameEn.trim(),
      name_cn: form.nameCn.trim() || null,
      division_id: form.divisionId,
      level,
      is_active: form.isActive,
    };
    setSaving(true);
    try {
      if (form.id != null) {
        await apiSendAbs(`/api/organization/positions/${form.id}`, "PUT", body);
      } else {
        await apiSendAbs("/api/organization/positions", "POST", body);
      }
      closeForm();
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteRow) return;
    setDeleting(true);
    try {
      await apiSendAbs(`/api/organization/positions/${deleteRow.id}`, "DELETE");
      setDeleteRow(null);
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Server deactivated the position because employees still use it.
        setNotice(t.userManagement.positionDeactivated);
        setDeleteRow(null);
        await load();
      } else {
        setError(e instanceof Error ? e.message : t.common.error);
        setDeleteRow(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text">{t.userManagement.positionsTitle}</h1>
          <p className="text-sm text-text-muted">{t.userManagement.positionsDesc}</p>
        </div>
        {canManageOrganizationPositions ? (
          <button
            type="button"
            onClick={openAdd}
            disabled={loading}
            className="cursor-pointer rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            + {t.userManagement.addPosition}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="mb-3 rounded-md border border-border bg-surface px-3 py-2 text-xs text-text-muted">
          {notice}
        </p>
      ) : null}

      {loading ? (
        <SkeletonTable />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              <col className="w-[20%]" />
              <col className="w-[20%]" />
              <col className="w-[10%]" />
              <col className="w-[20%]" />
              <col className="w-[10%]" />
              <col className="w-[20%]" />
            </colgroup>
            <thead className="border-b border-border-subtle bg-bg/40">
              <tr>
                <th className={th}>{t.userManagement.positionName}</th>
                <th className={th}>{t.userManagement.positionDivision}</th>
                <th className={`${th} !text-center`}>{t.userManagement.positionLevel}</th>
                <th className={`${th} !text-center`}>{t.userManagement.positionActive}</th>
                <th className={`${th} !text-center`}>{t.userManagement.positionEmployees}</th>
                <th className={`${th} !text-center`}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className={`${td} py-8 text-center`} colSpan={6}>
                    {t.userManagement.positionsEmpty}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const active = Boolean(row.is_active);
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/50"
                    >
                      <td className={`${td} text-text`}>{localizedName(row, lang)}</td>
                      <td className={td}>
                        {row.division_id != null
                          ? localizedName(
                              { name_en: row.division_name_en, name_cn: row.division_name_cn },
                              lang
                            )
                          : t.userManagement.crossDivision}
                      </td>
                      <td className={`${td} !text-center`}>{row.level}</td>
                      <td className={`${td} !text-center`}>
                        <span
                          className={
                            active
                              ? "rounded-full bg-accent-soft px-2 py-0.5 text-[11px] text-text"
                              : "rounded-full border border-border px-2 py-0.5 text-[11px] text-text-dim"
                          }
                        >
                          {active ? t.common.yes : t.common.no}
                        </span>
                      </td>
                      <td className={`${td} !text-center`}>{Number(row.employee_count ?? 0)}</td>
                      <td className={td}>
                        {canManageOrganizationPositions ? (
                          <div className="flex gap-1.5 justify-center">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="cursor-pointer rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover hover:text-text"
                            >
                              {t.common.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRow(row)}
                              className="cursor-pointer rounded border border-danger/40 px-2 py-1 text-[11px] text-danger hover:bg-danger/10"
                            >
                              {t.common.delete}
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {form ? (
        <Modal
          title={form.id != null ? t.userManagement.editPosition : t.userManagement.addPosition}
          onClose={closeForm}
          footer={
            <>
              <button
                type="button"
                onClick={closeForm}
                className="cursor-pointer rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-hover hover:text-text"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={saving}
                className="cursor-pointer rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? t.common.loading : t.common.save}
              </button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-3">
            {formError ? (
              <p className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                {formError}
              </p>
            ) : null}
            <div>
              <label className={labelCls}>
                {t.userManagement.positionNameEn}
                <span className="text-danger"> *</span>
              </label>
              <input
                className={inputCls}
                value={form.nameEn}
                onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>{t.userManagement.positionNameCn}</label>
              <input
                className={inputCls}
                value={form.nameCn}
                onChange={(e) => setForm({ ...form, nameCn: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>{t.userManagement.positionDivision}</label>
              <select
                className={`${inputCls} cursor-pointer`}
                value={form.divisionId ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    divisionId: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">{t.userManagement.crossDivision}</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {localizedName(d, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>
                {t.userManagement.positionLevel}
                <span className="text-danger"> *</span>
              </label>
              <input
                className={inputCls}
                type="number"
                min={1}
                step={1}
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
              />
            </div>
            {form.id != null ? (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-text-muted">
                <input
                  type="checkbox"
                  className="cursor-pointer"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                {t.userManagement.positionActive}
              </label>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {deleteRow ? (
        <ConfirmDialog
          title={t.confirmDelete.title}
          message={t.userManagement.deletePositionConfirm}
          busy={deleting}
          onCancel={() => setDeleteRow(null)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </div>
  );
}
