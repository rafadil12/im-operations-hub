"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGetAbs, apiSendAbs } from "@/lib/apiClient";
import { isProtectedRoleName } from "@/lib/auth/access";
import { GUEST_ROLE_NAME, isGuestRoleName } from "@/lib/auth/guestPolicy";
import { collectPermissionIds, groupPermissions } from "@/lib/auth/permissionTree";
import { fillTemplate, useLang } from "@/lib/i18n";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";
import { PermissionTreePicker } from "./PermissionTreePicker";

type Permission = {
  id: number;
  code: string;
  description: string | null;
};

type RoleRow = {
  id: number;
  name: string;
  description: string | null;
  permissionIds: number[];
};

type FormState = {
  name: string;
  description: string;
  permissionIds: number[];
};

const inputCls =
  "w-full rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-text-muted";
const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "px-3 py-2 text-xs text-text-muted";

export function RolesManager() {
  const { t } = useLang();
  const [rows, setRows] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editRow, setEditRow] = useState<RoleRow | null>(null);
  const [form, setForm] = useState<FormState>({
    name: "",
    description: "",
    permissionIds: [],
  });
  const [saving, setSaving] = useState(false);
  const [deleteRow, setDeleteRow] = useState<RoleRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        apiGetAbs<{ rows: RoleRow[] }>("/api/settings/roles"),
        apiGetAbs<{ rows: Permission[] }>("/api/settings/permissions"),
      ]);
      setRows(rolesRes.rows);
      setPermissions(permsRes.rows);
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
    setFormOpen(false);
    setEditRow(null);
    setFormError(null);
  };

  const openAdd = () => {
    setEditRow(null);
    setForm({ name: "", description: "", permissionIds: [] });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (row: RoleRow) => {
    setEditRow(row);
    setForm({
      name: row.name,
      description: row.description ?? "",
      permissionIds: [...row.permissionIds],
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = async () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError(t.common.required);
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: form.name.trim().toLowerCase(),
        description: form.description.trim() || null,
        permissionIds: form.permissionIds,
      };
      if (editRow) {
        await apiSendAbs(`/api/settings/roles/${editRow.id}`, "PUT", body);
      } else {
        await apiSendAbs("/api/settings/roles", "POST", body);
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
      await apiSendAbs(`/api/settings/roles/${deleteRow.id}`, "DELETE");
      setDeleteRow(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setDeleting(false);
    }
  };

  const permissionLabel = (id: number) => {
    const p = permissions.find((x) => x.id === id);
    return p?.description?.trim() || p?.code || String(id);
  };

  const selectedModulesCount = useMemo(() => {
    if (form.permissionIds.length === 0) return 0;
    const selectedSet = new Set(form.permissionIds);
    return groupPermissions(permissions).filter((node) =>
      collectPermissionIds(node).some((id) => selectedSet.has(id))
    ).length;
  }, [permissions, form.permissionIds]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text">{t.settings.rolesTitle}</h1>
          <p className="text-sm text-text-muted">{t.settings.rolesDesc}</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="cursor-pointer rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + {t.common.add}
        </button>
      </div>

      {error ? (
        <p className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      {loading ? (
        <SkeletonTable />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full border-collapse">
            <thead className="border-b border-border-subtle bg-bg/40">
              <tr>
                <th className={th}>{t.settings.roleName}</th>
                <th className={th}>{t.settings.roleDescription}</th>
                <th className={th}>{t.settings.permissions}</th>
                <th className={th}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className={`${td} py-8 text-center`} colSpan={4}>
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/50"
                  >
                    <td className={`${td} font-medium text-text`}>
                      <span>{row.name}</span>
                      {isGuestRoleName(row.name) ? (
                        <span className="ml-2 rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                          {t.settings.guestRoleBadge}
                        </span>
                      ) : isProtectedRoleName(row.name) ? (
                        <span className="ml-2 rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-text-dim">
                          {t.settings.systemRoleBadge}
                        </span>
                      ) : null}
                    </td>
                    <td className={td}>{row.description ?? "-"}</td>
                    <td className={td}>
                      <span className="text-text">{row.permissionIds.length}</span>
                      <span className="ml-1 text-text-dim">
                        ({row.permissionIds.slice(0, 3).map(permissionLabel).join(", ")}
                        {row.permissionIds.length > 3 ? "…" : ""})
                      </span>
                    </td>
                    <td className={td}>
                      <div className="flex gap-1.5">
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
                          disabled={isProtectedRoleName(row.name) || isGuestRoleName(row.name)}
                          className="cursor-pointer rounded border border-danger/40 px-2 py-1 text-[11px] text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t.common.delete}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {formOpen ? (
        <Modal
          title={
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5"
                  aria-hidden
                >
                  <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
                  <path d="M12 8.5v5M9.5 11h5" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="text-base font-semibold leading-tight text-text">
                  {editRow ? t.settings.editRoleTitle : t.settings.addRoleTitle}
                </div>
                <p className="mt-0.5 text-xs font-normal text-text-muted">
                  {t.settings.roleModalSubtitle}
                </p>
              </div>
            </div>
          }
          onClose={closeForm}
          size="md"
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-text-muted">
                {fillTemplate(t.settings.permissionSummaryFooter, {
                  count: form.permissionIds.length,
                  modules: selectedModulesCount,
                })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="cursor-pointer rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-hover hover:text-text"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={saving}
                  className="cursor-pointer rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? t.common.loading : t.common.save}
                </button>
              </div>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4">
            {formError ? (
              <p className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                {formError}
              </p>
            ) : null}
            {editRow && isGuestRoleName(editRow.name) ? (
              <p className="rounded-md border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-text-muted">
                {t.settings.guestRoleHint}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className={labelCls}>
                  {t.settings.roleNameLabel} <span className="text-danger">*</span>
                </label>
                <input
                  className={inputCls}
                  value={form.name}
                  disabled={
                    Boolean(editRow) &&
                    (isProtectedRoleName(editRow?.name) || isGuestRoleName(editRow?.name))
                  }
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder={editRow && isGuestRoleName(editRow.name) ? GUEST_ROLE_NAME : "e.g. operator"}
                />
              </div>
              <div>
                <label className={labelCls}>{t.settings.roleDescription}</label>
                <input
                  className={inputCls}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder={t.settings.roleDescriptionPlaceholder}
                />
              </div>
            </div>
            <PermissionTreePicker
              permissions={permissions}
              selectedIds={form.permissionIds}
              guestMode={Boolean(editRow && isGuestRoleName(editRow.name))}
              onChange={(permissionIds) => setForm((f) => ({ ...f, permissionIds }))}
            />
          </div>
        </Modal>
      ) : null}

      {deleteRow ? (
        <ConfirmDialog
          title={t.confirmDelete.title}
          message={t.settings.deleteRoleConfirm}
          busy={deleting}
          onCancel={() => setDeleteRow(null)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </div>
  );
}
