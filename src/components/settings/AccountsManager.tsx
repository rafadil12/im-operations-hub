"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiGetAbs, apiSendAbs } from "@/lib/apiClient";
import { isProtectedAccountEmployeeNo, isProtectedRoleName } from "@/lib/auth/access";
import { isGuestRoleName } from "@/lib/auth/guestPolicy";
import { localizedName, useLang } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";
import type { PeopleDivision, PeopleResponse, PeopleRow } from "@/lib/user-management/types";
import {
  AccountFormModal,
  type UnifiedFormState,
} from "./accounts/AccountFormModal";
import { AccountProfileModal } from "./accounts/AccountProfileModal";
import type {
  AccountRow,
  DivisionOption,
  EmploymentStatus,
  EmploymentType,
  ManagerOption,
  PositionOption,
  RoleOption,
} from "./accounts/accountsTypes";

type QuickFilter = "all" | "pic" | "activeLogin" | "inactiveLogin";
type EditTab = "login" | "employee";

const filterInputCls =
  "rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "px-3 py-2 text-xs text-text-muted";

const EMPTY_FORM: UnifiedFormState = {
  employeeNo: "",
  nameEn: "",
  nameCn: "",
  divisionId: null,
  positionId: null,
  managerId: null,
  workLocation: "",
  employmentType: "Permanent",
  joinDate: "",
  employmentStatus: "Active",
  includeInSchedule: true,
  includeInAttendance: true,
  showInOrgChart: true,
  showInDirectory: true,
  roleId: null,
  isActive: true,
  isDailyOperationPic: false,
  password: "",
  confirmPassword: "",
};

function StatusPill({
  tone,
  children,
}: {
  tone: "ok" | "off" | "active" | "inactive" | "muted" | "danger";
  children: ReactNode;
}) {
  const cls =
    tone === "active" || tone === "ok"
      ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700"
      : tone === "inactive" || tone === "off" || tone === "danger"
        ? "border border-rose-500/30 bg-rose-500/15 text-rose-700"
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

function KpiCard({
  title,
  value,
  hint,
  danger,
}: {
  title: string;
  value: number;
  hint: string;
  danger?: boolean;
}) {
  return (
    <div
      className={[
        "rounded-lg border bg-surface px-4 py-3",
        danger ? "border-rose-500/40" : "border-border-subtle",
      ].join(" ")}
    >
      <p className={`text-[11px] font-medium uppercase tracking-wide ${danger ? "text-rose-600" : "text-text-dim"}`}>
        {title}
      </p>
      <p className={`mt-1 text-2xl font-semibold ${danger ? "text-rose-600" : "text-text"}`}>
        {value}
      </p>
      <p className={`mt-0.5 text-[11px] ${danger ? "text-rose-500/80" : "text-text-dim"}`}>{hint}</p>
    </div>
  );
}

export function AccountsManager() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<PeopleRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [positions, setPositions] = useState<PositionOption[]>([]);
  const [search, setSearch] = useState("");
  const [filterDivisionId, setFilterDivisionId] = useState<number | null>(null);
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editRow, setEditRow] = useState<AccountRow | null>(null);
  const [editPeople, setEditPeople] = useState<PeopleRow | null>(null);
  const [editTab, setEditTab] = useState<EditTab>("login");
  const [profileRow, setProfileRow] = useState<PeopleRow | null>(null);
  const [deleteEmployeeRow, setDeleteEmployeeRow] = useState<PeopleRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setFormState] = useState<UnifiedFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);

  const setForm = (patch: Partial<UnifiedFormState>) => {
    setFormState((prev) => ({ ...prev, ...patch }));
  };

  const assignableRoles = roles.filter((role) => {
    if (isGuestRoleName(role.name)) return false;
    if (!isProtectedRoleName(role.name)) return true;
    return Boolean(editRow && isProtectedAccountEmployeeNo(editRow.employeeNo));
  });

  const managers: ManagerOption[] = useMemo(
    () =>
      rows
        .filter((row) => row.employee && row.employeeNo !== "SUPERADMIN")
        .map((row) => ({
          userId: row.userId,
          employeeNo: row.employeeNo,
          nameEn: row.nameEn,
          nameCn: row.nameCn,
        })),
    [rows],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [peopleRes, rolesRes, positionsRes] = await Promise.all([
        apiGetAbs<PeopleResponse>("/api/user-management/people"),
        apiGetAbs<{ rows: RoleOption[] }>("/api/settings/roles"),
        apiGetAbs<{
          data: {
            id: number;
            name_en: string;
            name_cn: string | null;
            division_id: number | null;
          }[];
        }>("/api/organization/positions"),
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
      setPositions(
        (positionsRes.data ?? []).map((position) => ({
          id: position.id,
          nameEn: position.name_en,
          nameCn: position.name_cn,
          divisionId: position.division_id,
        })),
      );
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
    setEditPeople(null);
    setEditTab("login");
    setFormError(null);
    setFormState(EMPTY_FORM);
    setTemporaryPassword(null);
  };

  const openAdd = () => {
    setEditRow(null);
    setEditPeople(null);
    setAddOpen(true);
    setEditTab("login");
    setFormState(EMPTY_FORM);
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

  const formFromPeople = (row: PeopleRow): UnifiedFormState => ({
    employeeNo: row.employeeNo ?? "",
    nameEn: row.nameEn ?? "",
    nameCn: row.nameCn ?? "",
    divisionId: row.divisionId,
    positionId: row.employee?.positionId ?? null,
    managerId: row.employee?.managerId ?? null,
    workLocation: row.employee?.workLocation ?? "",
    employmentType: (row.employee?.employmentType as EmploymentType) || "Permanent",
    joinDate: row.employee?.joinDate ?? "",
    employmentStatus: (row.employee?.employmentStatus as EmploymentStatus) || "Active",
    includeInSchedule: row.employee?.includeInSchedule ?? true,
    includeInAttendance: row.employee?.includeInAttendance ?? true,
    showInOrgChart: row.employee?.showInOrgChart ?? true,
    showInDirectory: row.employee?.showInDirectory ?? true,
    roleId: row.account?.roleId ?? null,
    isActive: row.account?.isActive ?? true,
    isDailyOperationPic: row.pic.isPic,
    password: "",
    confirmPassword: "",
  });

  const openEdit = (row: PeopleRow, tab: EditTab = "login") => {
    const account = toAccountRow(row);
    if (!account) {
      setFormError(t.settings.loginAccountMissing);
      return;
    }
    setProfileRow(null);
    setAddOpen(false);
    setEditRow(account);
    setEditPeople(row);
    setEditTab(tab);
    setFormState(formFromPeople(row));
    setFormError(null);
    setTemporaryPassword(null);
  };

  const validatePassword = (requirePassword: boolean) => {
    if (!requirePassword && !form.password && !form.confirmPassword) return true;
    if (requirePassword && !form.password) {
      setFormError(t.settings.passwordRequired);
      return false;
    }
    if (form.password !== form.confirmPassword) {
      setFormError(t.auth.passwordMismatch);
      return false;
    }
    if (form.password.length < 8) {
      setFormError(t.auth.passwordTooShort);
      return false;
    }
    return true;
  };

  const submitAdd = async (generateTemporaryPassword = false) => {
    if (!form.employeeNo.trim()) {
      setFormError(t.settings.employeeIdRequired);
      return;
    }
    if (!form.nameEn.trim() && !form.nameCn.trim()) {
      setFormError(t.common.required);
      return;
    }
    if (!generateTemporaryPassword && !validatePassword(true)) return;

    setSaving(true);
    setFormError(null);
    try {
      const body: Record<string, unknown> = {
        employee_no: form.employeeNo.trim(),
        name_en: form.nameEn.trim() || null,
        name_cn: form.nameCn.trim() || null,
        division_id: form.divisionId,
        role_id: form.roleId,
        is_active: true,
        is_daily_operation_pic: form.isDailyOperationPic,
        create_employee: true,
        position_id: form.positionId,
        manager_id: form.managerId,
        employment_type: form.employmentType,
        employment_status: form.employmentStatus,
        join_date: form.joinDate || null,
        work_location: form.workLocation.trim() || null,
        include_in_schedule: form.includeInSchedule,
        include_in_attendance: form.includeInAttendance,
        show_in_org_chart: form.showInOrgChart,
        show_in_directory: form.showInDirectory,
      };
      if (generateTemporaryPassword) {
        body.generate_temporary_password = true;
      } else {
        body.password = form.password;
        body.confirm_password = form.confirmPassword;
      }
      const res = await apiSendAbs<{
        ok: true;
        temporaryPassword?: string;
      }>("/api/settings/accounts", "POST", body);
      if (res.temporaryPassword) {
        setTemporaryPassword(res.temporaryPassword);
        setForm({ password: "", confirmPassword: "" });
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
    if (!editRow || !editPeople) return;

    if (editTab === "login") {
      if (!generateTemporaryPassword && !validatePassword(false)) return;

      setSaving(true);
      setFormError(null);
      try {
        const body: Record<string, unknown> = {
          role_id: form.roleId,
          is_active: form.isActive,
          is_daily_operation_pic: form.isActive ? form.isDailyOperationPic : false,
        };
        if (generateTemporaryPassword) {
          body.generate_temporary_password = true;
        } else if (form.password) {
          body.password = form.password;
          body.confirm_password = form.confirmPassword;
        }
        const res = await apiSendAbs<{
          ok: true;
          temporaryPassword?: string;
        }>(`/api/settings/accounts/${editRow.id}`, "PUT", body);
        if (res.temporaryPassword) {
          setTemporaryPassword(res.temporaryPassword);
          setForm({ password: "", confirmPassword: "" });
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
      return;
    }

    if (!form.nameEn.trim() && !form.nameCn.trim()) {
      setFormError(t.common.required);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const nextNameEn = form.nameEn.trim() || null;
      const nextNameCn = form.nameCn.trim() || null;
      const personalChanged =
        nextNameEn !== (editPeople.nameEn ?? null) ||
        nextNameCn !== (editPeople.nameCn ?? null) ||
        form.divisionId !== editPeople.divisionId;

      if (personalChanged) {
        await apiSendAbs(`/api/settings/accounts/${editRow.id}`, "PUT", {
          name_en: nextNameEn,
          name_cn: nextNameCn,
          division_id: form.divisionId,
        });
      }

      await apiSendAbs(`/api/organization/employees/${editRow.userId}`, "PUT", {
        employee_id: form.employeeNo.trim(),
        name: nextNameEn || nextNameCn,
        name_cn: nextNameCn,
        position_id: form.positionId,
        manager_id: form.managerId,
        employment_type: form.employmentType,
        employment_status: form.employmentStatus,
        join_date: form.joinDate || null,
        work_location: form.workLocation.trim() || null,
        include_in_schedule: form.includeInSchedule,
        include_in_attendance: form.includeInAttendance,
        show_in_org_chart: form.showInOrgChart,
        show_in_directory: form.showInDirectory,
      });

      closeForm();
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t.common.error);
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteEmployeeOrg = async () => {
    if (!deleteEmployeeRow?.employee) return;
    setDeleting(true);
    setError(null);
    try {
      await apiSendAbs(`/api/organization/employees/${deleteEmployeeRow.userId}`, "DELETE");
      setDeleteEmployeeRow(null);
      setProfileRow(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setDeleteEmployeeRow(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filterDivisionId != null && row.divisionId !== filterDivisionId) return false;
      if (quick === "pic" && !row.pic.isPic) return false;
      if (quick === "activeLogin" && !(row.account && row.account.isActive)) return false;
      if (quick === "inactiveLogin" && !(row.account && !row.account.isActive)) return false;
      if (!needle) return true;
      return [row.employeeNo, row.nameEn, row.nameCn].some((value) =>
        (value ?? "").toLowerCase().includes(needle),
      );
    });
  }, [rows, search, filterDivisionId, quick]);

  const kpis = useMemo(() => {
    const total = rows.length;
    const activeLogin = rows.filter((row) => row.account?.isActive).length;
    const inactiveLogin = rows.filter((row) => row.account && !row.account.isActive).length;
    const pic = rows.filter((row) => row.pic.isPic).length;
    return { total, activeLogin, inactiveLogin, pic };
  }, [rows]);

  const quickFilters: { id: QuickFilter; label: string }[] = [
    { id: "all", label: t.userManagement.filterAll },
    { id: "activeLogin", label: t.settings.filterActiveLogin },
    { id: "inactiveLogin", label: t.settings.filterInactiveLogin },
    { id: "pic", label: t.userManagement.filterPic },
  ];

  const displayName = (row: AccountRow) => {
    if (lang === "cn") return row.nameCn || row.nameEn || row.employeeNo || "-";
    return row.nameEn || row.nameCn || row.employeeNo || "-";
  };

  const modalOpen = addOpen || Boolean(editRow);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text">{t.settings.accountsTitle}</h1>
          <p className="text-sm text-text-muted">{t.settings.accountsSubtitle}</p>
          <p className="mt-0.5 text-xs text-text-dim">{t.settings.accountsDesc}</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + {t.settings.addAccountEmployee}
        </button>
      </div>

      {error ? (
        <p className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title={t.settings.totalDirectory}
          value={kpis.total}
          hint={t.settings.totalDirectoryHint}
        />
        <KpiCard
          title={t.settings.activeLoginAccounts}
          value={kpis.activeLogin}
          hint={t.settings.activeLoginHint}
        />
        <KpiCard
          title={t.settings.picAssignedCount}
          value={kpis.pic}
          hint={t.settings.picAssignedHint}
        />
        <KpiCard
          title={t.settings.inactiveLoginAccounts}
          value={kpis.inactiveLogin}
          hint={t.settings.inactiveLoginHint}
          danger
        />
      </div>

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
        <p className="ml-auto text-xs text-text-dim">
          {filtered.length} {t.settings.recordsCount}
        </p>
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
                            <StatusPill tone={row.account.isActive ? "ok" : "danger"}>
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
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setProfileRow(row)}
                            className="rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover hover:text-text"
                          >
                            {t.settings.viewProfile}
                          </button>
                          {account ? (
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover hover:text-text"
                            >
                              {t.settings.editUnified}
                            </button>
                          ) : null}
                        </div>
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
          mode={addOpen ? "add" : "edit"}
          editRow={editRow}
          editTab={editTab}
          onEditTabChange={setEditTab}
          form={form}
          setForm={setForm}
          assignableRoles={assignableRoles}
          divisions={divisions}
          positions={positions}
          managers={managers.filter((manager) => manager.userId !== editRow?.userId)}
          formError={formError}
          temporaryPassword={temporaryPassword}
          saving={saving}
          displayName={displayName}
          onClose={closeForm}
          onSubmit={(generate) => void (addOpen ? submitAdd(generate) : submitEdit(generate))}
        />
      ) : null}

      {profileRow ? (
        <AccountProfileModal
          t={t}
          lang={lang}
          row={profileRow}
          onClose={() => setProfileRow(null)}
          onEdit={
            profileRow.account
              ? () => openEdit(profileRow, "login")
              : undefined
          }
          onDeleteEmployeeOrg={() => setDeleteEmployeeRow(profileRow)}
          canDeleteEmployeeOrg={Boolean(
            profileRow.employee &&
              profileRow.employee.employmentStatus &&
              profileRow.employee.employmentStatus !== "Active" &&
              profileRow.employeeNo !== "SUPERADMIN",
          )}
        />
      ) : null}

      {deleteEmployeeRow ? (
        <ConfirmDialog
          title={t.confirmDelete.title}
          message={t.settings.deleteEmployeeOrg}
          busy={deleting}
          onCancel={() => setDeleteEmployeeRow(null)}
          onConfirm={() => void confirmDeleteEmployeeOrg()}
        />
      ) : null}
    </div>
  );
}
