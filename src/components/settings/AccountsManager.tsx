"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiGetAbs, apiSendAbs } from "@/lib/apiClient";
import { isProtectedAccountEmployeeNo, isProtectedRoleName } from "@/lib/auth/access";
import { isGuestRoleName } from "@/lib/auth/guestPolicy";
import { localizedName, useLang } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";
import type { PeopleDivision, PeopleResponse, PeopleRow } from "@/lib/user-management/types";
import { AccountFormModal } from "./accounts/AccountFormModal";
import type { AccountRow, DivisionOption, RoleOption } from "./accounts/accountsTypes";

type QuickFilter = "all" | "accountNoEmployee" | "employeeNoAccount" | "pic";

const filterInputCls =
  "rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "px-3 py-2 text-xs text-text-muted";

function StatusPill({
  tone,
  children,
}: {
  tone: "ok" | "off" | "active" | "inactive" | "muted";
  children: ReactNode;
}) {
  const cls =
    tone === "active"
      ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700"
      : tone === "inactive"
        ? "border border-rose-500/30 bg-rose-500/15 text-rose-700"
      : tone === "ok"
      ? "bg-accent-soft text-text"
      : tone === "off"
        ? "border border-danger/40 text-danger"
        : "border border-border text-text-dim";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {children}
    </span>
  );
}

function employmentStatusTone(status: string): "active" | "inactive" | "muted" {
  const value = status.trim().toLowerCase();
  if (value === "active") return "active";
  if (value === "inactive" || value === "resigned" || value === "terminated") return "inactive";
  return "muted";
}

export function AccountsManager() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<PeopleRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [search, setSearch] = useState("");
  const [filterDivisionId, setFilterDivisionId] = useState<number | null>(null);
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editRow, setEditRow] = useState<AccountRow | null>(null);
  const [deleteRow, setDeleteRow] = useState<AccountRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [employeeNo, setEmployeeNo] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameCn, setNameCn] = useState("");
  const [divisionId, setDivisionId] = useState<number | null>(null);
  const [roleId, setRoleId] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [isDailyOperationPic, setIsDailyOperationPic] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);

  const assignableRoles = roles.filter((role) => {
    if (isGuestRoleName(role.name)) return false;
    if (!isProtectedRoleName(role.name)) return true;
    return Boolean(editRow && isProtectedAccountEmployeeNo(editRow.employeeNo));
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [peopleRes, rolesRes] = await Promise.all([
        apiGetAbs<PeopleResponse>("/api/user-management/people"),
        apiGetAbs<{ rows: RoleOption[] }>("/api/settings/roles"),
      ]);
      setRows(peopleRes.rows);
      setDivisions(
        peopleRes.divisions.map((division: PeopleDivision) => ({
          id: division.id,
          nameEn: division.nameEn,
          nameCn: division.nameCn,
        })),
      );
      setRoles(rolesRes.rows);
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
    setAddOpen(false);
    setEditRow(null);
    setFormError(null);
    setEmployeeNo("");
    setNameEn("");
    setNameCn("");
    setDivisionId(null);
    setIsDailyOperationPic(false);
    setPassword("");
    setConfirmPassword("");
    setTemporaryPassword(null);
  };

  const openAdd = () => {
    setEditRow(null);
    setAddOpen(true);
    setEmployeeNo("");
    setNameEn("");
    setNameCn("");
    setDivisionId(null);
    setRoleId(null);
    setIsActive(true);
    setIsDailyOperationPic(false);
    setPassword("");
    setConfirmPassword("");
    setFormError(null);
    setTemporaryPassword(null);
  };

  const toAccountRow = (row: PeopleRow): AccountRow | null => {
    if (!row.account) return null;
    return {
      id: row.account.systemUserId,
      userId: row.userId,
      employeeNo: row.employeeNo,
      nameEn: row.nameEn,
      nameCn: row.nameCn,
      divisionId: row.divisionId,
      divisionNameEn: row.divisionNameEn,
      divisionNameCn: row.divisionNameCn,
      isActive: row.account.isActive,
      isDailyOperationPic: row.pic.isPic,
      roleId: row.account.roleId,
      roleName: row.account.roleName,
    };
  };

  const openEdit = (row: PeopleRow) => {
    const account = toAccountRow(row);
    if (!account) return;
    setAddOpen(false);
    setEditRow(account);
    setDivisionId(account.divisionId);
    setRoleId(account.roleId);
    setIsActive(account.isActive);
    setIsDailyOperationPic(account.isDailyOperationPic);
    setPassword("");
    setConfirmPassword("");
    setFormError(null);
    setTemporaryPassword(null);
  };

  const submitAdd = async (generateTemporaryPassword = false) => {
    if (!employeeNo.trim()) {
      setFormError(t.settings.employeeIdRequired);
      return;
    }
    if (!nameEn.trim() && !nameCn.trim()) {
      setFormError(t.common.required);
      return;
    }
    if (!generateTemporaryPassword) {
      if (!password) {
        setFormError(t.settings.passwordRequired);
        return;
      }
      if (password !== confirmPassword) {
        setFormError(t.auth.passwordMismatch);
        return;
      }
      if (password.length < 8) {
        setFormError(t.auth.passwordTooShort);
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      const body: {
        employee_no: string;
        name_en: string | null;
        name_cn: string | null;
        division_id: number | null;
        role_id: number | null;
        is_active: boolean;
        is_daily_operation_pic: boolean;
        password?: string;
        confirm_password?: string;
        generate_temporary_password?: boolean;
      } = {
        employee_no: employeeNo.trim(),
        name_en: nameEn.trim() || null,
        name_cn: nameCn.trim() || null,
        division_id: divisionId,
        role_id: roleId,
        is_active: isActive,
        is_daily_operation_pic: isActive ? isDailyOperationPic : false,
      };
      if (generateTemporaryPassword) {
        body.generate_temporary_password = true;
      } else {
        body.password = password;
        body.confirm_password = confirmPassword;
      }
      const res = await apiSendAbs<{
        ok: true;
        temporaryPassword?: string;
      }>("/api/settings/accounts", "POST", body);
      if (res.temporaryPassword) {
        setTemporaryPassword(res.temporaryPassword);
        setPassword("");
        setConfirmPassword("");
        await load();
        return;
      }
      closeForm();
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (generateTemporaryPassword = false) => {
    if (!editRow) return;

    if (!generateTemporaryPassword && (password || confirmPassword)) {
      if (password !== confirmPassword) {
        setFormError(t.auth.passwordMismatch);
        return;
      }
      if (password.length < 8) {
        setFormError(t.auth.passwordTooShort);
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      const body: {
        role_id: number | null;
        is_active: boolean;
        division_id: number | null;
        is_daily_operation_pic: boolean;
        password?: string;
        confirm_password?: string;
        generate_temporary_password?: boolean;
      } = {
        role_id: roleId,
        is_active: isActive,
        division_id: divisionId,
        is_daily_operation_pic: isActive ? isDailyOperationPic : false,
      };
      if (generateTemporaryPassword) {
        body.generate_temporary_password = true;
      } else if (password) {
        body.password = password;
        body.confirm_password = confirmPassword;
      }
      const res = await apiSendAbs<{
        ok: true;
        temporaryPassword?: string;
      }>(`/api/settings/accounts/${editRow.id}`, "PUT", body);
      if (res.temporaryPassword) {
        setTemporaryPassword(res.temporaryPassword);
        setPassword("");
        setConfirmPassword("");
        await load();
        return;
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
    setError(null);
    try {
      await apiSendAbs(`/api/settings/accounts/${deleteRow.id}`, "DELETE");
      setDeleteRow(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setDeleteRow(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filterDivisionId != null && row.divisionId !== filterDivisionId) return false;
      if (quick === "accountNoEmployee" && !(row.account && !row.employee)) return false;
      if (quick === "employeeNoAccount" && !(row.employee && !row.account)) return false;
      if (quick === "pic" && !row.pic.isPic) return false;
      if (!needle) return true;
      return [row.employeeNo, row.nameEn, row.nameCn].some((value) =>
        (value ?? "").toLowerCase().includes(needle),
      );
    });
  }, [rows, search, filterDivisionId, quick]);

  const quickFilters: { id: QuickFilter; label: string }[] = [
    { id: "all", label: t.userManagement.filterAll },
    { id: "accountNoEmployee", label: t.userManagement.filterAccountNoEmployee },
    { id: "employeeNoAccount", label: t.userManagement.filterEmployeeNoAccount },
    { id: "pic", label: t.userManagement.filterPic },
  ];

  const displayName = (row: AccountRow) => {
    if (lang === "cn") return row.nameCn || row.nameEn || row.employeeNo || "-";
    return row.nameEn || row.nameCn || row.employeeNo || "-";
  };

  const modalOpen = addOpen || Boolean(editRow);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text">{t.settings.accountsTitle}</h1>
          <p className="text-sm text-text-muted">{t.settings.accountsDesc}</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + {t.common.add}
        </button>
      </div>

      {error ? (
        <p className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          className={`${filterInputCls} w-64`}
          placeholder={t.userManagement.searchPlaceholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className={filterInputCls}
          value={filterDivisionId ?? ""}
          onChange={(event) =>
            setFilterDivisionId(event.target.value ? Number(event.target.value) : null)
          }
        >
          <option value="">{t.userManagement.allDivisions}</option>
          {divisions.map((division) => (
            <option key={division.id} value={division.id}>
              {localizedName({ name_en: division.nameEn, name_cn: division.nameCn }, lang)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5">
          {quickFilters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setQuick(filter.id)}
              className={[
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                quick === filter.id
                  ? "bg-accent-soft text-text"
                  : "border border-border text-text-muted hover:bg-surface-hover hover:text-text",
              ].join(" ")}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonTable />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full border-collapse">
            <thead className="border-b border-border-subtle bg-bg/40">
              <tr>
                <th className={th}>{t.settings.employeeNo}</th>
                <th className={th}>{t.userManagement.colPerson}</th>
                <th className={th}>{t.userManagement.colDivision}</th>
                <th className={th}>{t.userManagement.colAccount}</th>
                <th className={th}>{t.userManagement.colEmployee}</th>
                <th className={th}>{t.userManagement.colPic}</th>
                <th className={th}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td className={`${td} py-8 text-center`} colSpan={7}>
                    {t.userManagement.peopleEmpty}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const account = toAccountRow(row);
                  const protectedAccount = isProtectedAccountEmployeeNo(row.employeeNo);
                  return (
                    <tr
                      key={row.userId}
                      className="border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/50"
                    >
                      <td className={`${td} text-text`}>{row.employeeNo ?? "-"}</td>
                      <td className={td}>
                        {localizedName({ name_en: row.nameEn, name_cn: row.nameCn }, lang)}
                      </td>
                      <td className={td}>
                        {row.divisionId != null
                          ? localizedName(
                              { name_en: row.divisionNameEn, name_cn: row.divisionNameCn },
                              lang,
                            )
                          : t.settings.noDivision}
                      </td>
                      <td className={td}>
                        {row.account ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>{row.account.roleName ?? t.userManagement.noRole}</span>
                            <StatusPill tone={row.account.isActive ? "ok" : "off"}>
                              {row.account.isActive
                                ? t.userManagement.accountActive
                                : t.userManagement.accountInactive}
                            </StatusPill>
                          </span>
                        ) : (
                          <StatusPill tone="muted">{t.userManagement.noAccount}</StatusPill>
                        )}
                      </td>
                      <td className={td}>
                        {row.employee ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>
                              {localizedName(
                                {
                                  name_en: row.employee.positionNameEn,
                                  name_cn: row.employee.positionNameCn,
                                },
                                lang,
                              )}
                            </span>
                            {row.employee.employmentStatus ? (
                              <StatusPill tone={employmentStatusTone(row.employee.employmentStatus)}>
                                {row.employee.employmentStatus}
                              </StatusPill>
                            ) : null}
                          </span>
                        ) : (
                          <StatusPill tone="muted">{t.userManagement.noEmployee}</StatusPill>
                        )}
                      </td>
                      <td className={td}>
                        {row.pic.isPic ? t.userManagement.isPic : "-"}
                      </td>
                      <td className={td}>
                        {account ? (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover hover:text-text"
                            >
                              {t.common.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRow(account)}
                              disabled={protectedAccount}
                              className="rounded border border-danger/40 px-2 py-1 text-[11px] text-danger hover:bg-danger/10 disabled:opacity-40"
                            >
                              {t.common.delete}
                            </button>
                          </div>
                        ) : (
                          <span className="text-text-dim">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen ? (
        <AccountFormModal
          t={t}
          lang={lang}
          addOpen={addOpen}
          editRow={editRow}
          assignableRoles={assignableRoles}
          divisions={divisions}
          employeeNo={employeeNo}
          nameEn={nameEn}
          nameCn={nameCn}
          divisionId={divisionId}
          roleId={roleId}
          isActive={isActive}
          isDailyOperationPic={isDailyOperationPic}
          password={password}
          confirmPassword={confirmPassword}
          formError={formError}
          temporaryPassword={temporaryPassword}
          saving={saving}
          setEmployeeNo={setEmployeeNo}
          setNameEn={setNameEn}
          setNameCn={setNameCn}
          setDivisionId={setDivisionId}
          setRoleId={setRoleId}
          setIsActive={setIsActive}
          setIsDailyOperationPic={setIsDailyOperationPic}
          setPassword={setPassword}
          setConfirmPassword={setConfirmPassword}
          displayName={displayName}
          onClose={closeForm}
          onSubmit={(generate) => void (addOpen ? submitAdd(generate) : submitEdit(generate))}
        />
      ) : null}

      {deleteRow ? (
        <ConfirmDialog
          title={t.confirmDelete.title}
          message={t.settings.deleteAccountConfirm}
          busy={deleting}
          onCancel={() => setDeleteRow(null)}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}
