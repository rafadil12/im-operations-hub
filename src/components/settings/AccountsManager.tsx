"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  Eye,
  KeyRound,
  Search,
  UserRound,
  UserX,
} from "lucide-react";
import { apiGetAbs, apiSendAbs } from "@/lib/apiClient";
import { isProtectedAccountEmployeeNo, isProtectedRoleName } from "@/lib/auth/access";
import { isGuestRoleName } from "@/lib/auth/guestPolicy";
import { localizedName, useLang } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";
import type { PeopleDivision, PeopleResponse, PeopleRow } from "@/lib/user-management/types";
import {
  isGeneralManagerPositionName,
  resolveReportsToAfterPositionChange,
} from "@/lib/organization/reportsToOptions";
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
import { accountsTh as th, accountsTd as td, personInitials } from "./accounts/accountsTypes";

type QuickFilter = "all" | "pic" | "activeLogin" | "inactiveLogin";
type SortKey = "employeeNo" | "person" | "division" | "account" | "employee" | "pic";
type EditTab = "login" | "employee";

const filterInputCls =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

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

function StatusDot({ tone }: { tone: "ok" | "danger" | "muted" | "pic" }) {
  const cls =
    tone === "ok"
      ? "bg-emerald-500"
      : tone === "danger"
        ? "bg-rose-500"
        : tone === "pic"
          ? "bg-violet-500"
          : "bg-text-dim";
  return <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} aria-hidden />;
}

/** Role badge: pill + colored dot, green when login active / red when inactive. */
function RoleDotPill({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const tone = active ? "ok" : "danger";
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold lowercase",
        active
          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 [[data-theme=dark]_&]:border-success/40 [[data-theme=dark]_&]:bg-success/15 [[data-theme=dark]_&]:text-success"
          : "border-rose-500/35 bg-rose-500/10 text-rose-700 [[data-theme=dark]_&]:border-danger/40 [[data-theme=dark]_&]:bg-danger/15 [[data-theme=dark]_&]:text-danger",
      ].join(" ")}
    >
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}

/** Position label: colored dot + text by employment status. */
function PositionDotLabel({
  tone,
  children,
}: {
  tone: "ok" | "danger" | "muted";
  children: ReactNode;
}) {
  const textCls =
    tone === "ok"
      ? "text-text"
      : tone === "danger"
        ? "text-rose-700"
        : "text-text-dim";
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${textCls}`}>
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}

function PicPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/35 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
      <StatusDot tone="pic" />
      {children}
    </span>
  );
}

function MutedPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-text-dim">
      <StatusDot tone="muted" />
      {children}
    </span>
  );
}

function employmentStatusTone(status: string): "ok" | "danger" | "muted" {
  const value = status.trim().toLowerCase();
  if (value === "active") return "ok";
  if (value === "inactive" || value === "resigned" || value === "terminated" || value === "on leave") {
    return "danger";
  }
  return "muted";
}

function KpiCard({
  title,
  value,
  hint,
  icon,
  color,
}: {
  title: string;
  value: number;
  hint: string;
  icon: ReactNode;
  color: "blue" | "green" | "purple" | "red";
}) {
  const tone =
    color === "green"
      ? {
          bar: "#10B981",
          icon: "bg-emerald-500/10 text-emerald-600",
          value: "text-text",
        }
      : color === "purple"
        ? {
            bar: "#8B5CF6",
            icon: "bg-violet-500/10 text-violet-600",
            value: "text-text",
          }
        : color === "red"
          ? {
              bar: "#EF4444",
              icon: "bg-rose-500/10 text-rose-600",
              value: "text-rose-600",
            }
          : {
              bar: "#3B82F6",
              icon: "bg-sky-500/10 text-sky-600",
              value: "text-text",
            };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-surface p-4 shadow-sm">
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, ${tone.bar}, transparent)` }}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
            {title}
          </p>
          <p className={`mt-2 text-3xl font-black tracking-tight ${tone.value}`}>{value}</p>
          <p className="mt-1 text-[11px] text-text-dim">{hint}</p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}
        >
          {icon}
        </div>
      </div>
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
  const [quick, setQuick] = useState<QuickFilter>("activeLogin");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editRow, setEditRow] = useState<AccountRow | null>(null);
  const [editPeople, setEditPeople] = useState<PeopleRow | null>(null);
  const [editTab, setEditTab] = useState<EditTab>("login");
  const [profileRow, setProfileRow] = useState<PeopleRow | null>(null);
  const [toggleRow, setToggleRow] = useState<PeopleRow | null>(null);
  const [toggling, setToggling] = useState(false);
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
          positionNameEn: row.employee?.positionNameEn ?? null,
          divisionId: row.divisionId,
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
    managerId: resolveReportsToAfterPositionChange({
      positionNameEn: row.employee?.positionNameEn ?? null,
      currentManagerId: row.employee?.managerId ?? null,
      employeeUserId: row.userId,
      employeeDivisionId: row.divisionId,
      candidates: rows
        .filter((candidate) => candidate.employee)
        .map((candidate) => ({
          userId: candidate.userId,
          positionNameEn: candidate.employee?.positionNameEn ?? null,
          divisionId: candidate.divisionId,
        })),
    }),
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

  const managerIdForSave = () => {
    const positionName =
      positions.find((position) => position.id === form.positionId)?.nameEn ?? null;
    return isGeneralManagerPositionName(positionName) ? null : form.managerId;
  };

  const submitAdd = async (generateTemporaryPassword = false) => {
    if (!form.employeeNo.trim()) {
      setFormError(t.settings.employeeIdRequired);
      return;
    }
    if (!form.nameEn.trim() || !form.nameCn.trim()) {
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
        manager_id: managerIdForSave(),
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

    if (!form.nameEn.trim() || !form.nameCn.trim()) {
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
        manager_id: managerIdForSave(),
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

  const confirmToggleActive = async () => {
    if (!toggleRow?.account) return;
    setToggling(true);
    setError(null);
    try {
      await apiSendAbs(`/api/settings/accounts/${toggleRow.account.systemUserId}`, "PUT", {
        is_active: !toggleRow.account.isActive,
      });
      setToggleRow(null);
      setProfileRow(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setToggleRow(null);
    } finally {
      setToggling(false);
    }
  };

  const canToggle = (row: PeopleRow) =>
    Boolean(row.account) && !isProtectedAccountEmployeeNo(row.employeeNo);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const result = rows.filter((row) => {
      if (filterDivisionId != null && row.divisionId !== filterDivisionId) return false;
      if (quick === "pic" && !row.pic.isPic) return false;
      if (quick === "activeLogin" && !(row.account && row.account.isActive)) return false;
      if (quick === "inactiveLogin" && !(row.account && !row.account.isActive)) return false;
      if (!needle) return true;
      return [row.employeeNo, row.nameEn, row.nameCn].some((value) =>
        (value ?? "").toLowerCase().includes(needle),
      );
    });
    if (!sort) return result;
    const sortValue = (row: PeopleRow): string => {
      switch (sort.key) {
        case "employeeNo":
          return row.employeeNo ?? "";
        case "person":
          return localizedName({ name_en: row.nameEn, name_cn: row.nameCn }, lang);
        case "division":
          return row.divisionId != null
            ? localizedName({ name_en: row.divisionNameEn, name_cn: row.divisionNameCn }, lang)
            : t.settings.noDivision;
        case "account":
          return row.account ? (row.account.roleName ?? t.userManagement.noRole) : "";
        case "employee":
          return row.employee
            ? localizedName(
                { name_en: row.employee.positionNameEn, name_cn: row.employee.positionNameCn },
                lang,
              )
            : "";
        case "pic":
          return row.pic.isPic ? "1" : "0";
      }
    };
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...result].sort(
      (a, b) =>
        factor *
        sortValue(a).localeCompare(sortValue(b), undefined, { numeric: true, sensitivity: "base" }),
    );
  }, [rows, search, filterDivisionId, quick, sort, lang, t]);

  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev?.key !== key ? { key, dir: "asc" } : prev.dir === "asc" ? { key, dir: "desc" } : null,
    );

  const sortableTh = (key: SortKey, label: string) => {
    const active = sort?.key === key;
    const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={th} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          onClick={() => toggleSort(key)}
          title={active && sort.dir === "asc" ? t.common.sortDesc : t.common.sortAsc}
          className={`inline-flex cursor-pointer items-center gap-1 uppercase hover:text-text ${active ? "text-text" : ""}`}
        >
          {label}
          <Icon size={11} className={active ? "" : "opacity-50"} />
        </button>
      </th>
    );
  };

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
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">
            {t.settings.accountsTitle}
          </h1>
          <p className="mt-0.5 text-sm font-medium text-text-muted">
            {t.settings.accountsSubtitle}
          </p>
          <p className="mt-1 max-w-2xl text-xs text-text-dim">{t.settings.accountsDesc}</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-90"
        >
          + {t.settings.addAccountEmployee}
        </button>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title={t.settings.totalDirectory}
          value={kpis.total}
          hint={t.settings.totalDirectoryHint}
          icon={<UserRound size={18} />}
          color="blue"
        />
        <KpiCard
          title={t.settings.activeLoginAccounts}
          value={kpis.activeLogin}
          hint={t.settings.activeLoginHint}
          icon={<KeyRound size={18} />}
          color="green"
        />
        <KpiCard
          title={t.settings.picAssignedCount}
          value={kpis.pic}
          hint={t.settings.picAssignedHint}
          icon={<BadgeCheck size={18} />}
          color="purple"
        />
        <KpiCard
          title={t.settings.inactiveLoginAccounts}
          value={kpis.inactiveLogin}
          hint={t.settings.inactiveLoginHint}
          icon={<UserX size={18} />}
          color="red"
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-dim"
          />
          <input
            type="search"
            className={`${filterInputCls} w-64 pl-9`}
            placeholder={t.userManagement.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <select
          className={`${filterInputCls} cursor-pointer`}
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
                "cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                quick === filter.id
                  ? "bg-accent text-white"
                  : "border border-border bg-surface text-text-muted hover:bg-surface-hover hover:text-text",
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
        <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface shadow-sm">
          <table className="w-full border-collapse">
            <thead className="border-b border-border-subtle bg-bg/50">
              <tr>
                {sortableTh("employeeNo", t.settings.employeeNo)}
                {sortableTh("person", t.userManagement.colPerson)}
                {sortableTh("division", t.userManagement.colDivision)}
                {sortableTh("account", t.userManagement.colAccount)}
                {sortableTh("employee", t.userManagement.colEmployee)}
                {sortableTh("pic", t.userManagement.colPic)}
                <th className={th}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td className={`${td} py-10 text-center`} colSpan={7}>
                    {t.userManagement.peopleEmpty}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const account = toAccountRow(row);
                  const initials = personInitials(row.nameEn, row.nameCn, row.employeeNo);
                  const nameEn = row.nameEn || row.nameCn || "-";
                  const nameCn = row.nameCn && row.nameEn ? row.nameCn : null;
                  return (
                    <tr
                      key={row.userId}
                      className="cursor-pointer border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/60"
                      onClick={() => setProfileRow(row)}
                    >
                      <td className={`${td} font-medium text-text`}>{row.employeeNo ?? "-"}</td>
                      <td className={td}>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-[11px] font-bold text-sky-700">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-text">{nameEn}</p>
                            {nameCn ? (
                              <p className="truncate text-[11px] text-text-dim">{nameCn}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className={td}>
                        {row.divisionId != null ? (
                          localizedName(
                            { name_en: row.divisionNameEn, name_cn: row.divisionNameCn },
                            lang,
                          )
                        ) : (
                          <span className="italic text-text-dim">{t.settings.noDivision}</span>
                        )}
                      </td>
                      <td className={td}>
                        {row.account ? (
                          <RoleDotPill active={row.account.isActive}>
                            {row.account.roleName ?? t.userManagement.noRole}
                          </RoleDotPill>
                        ) : (
                          <MutedPill>{t.userManagement.noAccount}</MutedPill>
                        )}
                      </td>
                      <td className={td}>
                        {row.employee ? (
                          <PositionDotLabel
                            tone={employmentStatusTone(row.employee.employmentStatus ?? "")}
                          >
                            {localizedName(
                              {
                                name_en: row.employee.positionNameEn,
                                name_cn: row.employee.positionNameCn,
                              },
                              lang,
                            )}
                          </PositionDotLabel>
                        ) : (
                          <MutedPill>{t.userManagement.noEmployee}</MutedPill>
                        )}
                      </td>
                      <td className={td}>
                        {row.pic.isPic ? (
                          <PicPill>{t.userManagement.isPic}</PicPill>
                        ) : (
                          <span className="text-text-dim">—</span>
                        )}
                      </td>
                      <td className={td} onClick={(event) => event.stopPropagation()}>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setProfileRow(row)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-text-muted hover:bg-surface-hover hover:text-text"
                            title={t.settings.viewProfile}
                          >
                            <Eye size={12} />
                            {t.settings.viewProfile}
                          </button>
                          {account ? (
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="cursor-pointer rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-text-muted hover:bg-surface-hover hover:text-text"
                            >
                              {t.settings.editUnified}
                            </button>
                          ) : null}
                          {canToggle(row) ? (
                            <button
                              type="button"
                              onClick={() => setToggleRow(row)}
                              className={
                                row.account?.isActive
                                  ? "cursor-pointer rounded-lg border border-danger/40 px-2 py-1 text-[11px] font-medium text-danger hover:bg-danger/10"
                                  : "cursor-pointer rounded-lg border border-emerald-500/40 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/10 [[data-theme=dark]_&]:border-success/40 [[data-theme=dark]_&]:text-success [[data-theme=dark]_&]:hover:bg-success/10"
                              }
                            >
                              {row.account?.isActive ? t.settings.disableAccount : t.settings.enableAccount}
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
          <div className="flex items-center justify-between border-t border-border-subtle px-4 py-3 text-[11px] text-text-dim">
            <span>
              {filtered.length} {t.settings.recordsCount}
            </span>
          </div>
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
          managers={managers}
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
        />
      ) : null}

      {toggleRow?.account ? (
        <ConfirmDialog
          title={
            toggleRow.account.isActive
              ? t.settings.disableAccountTitle
              : t.settings.enableAccountTitle
          }
          message={
            toggleRow.account.isActive
              ? t.settings.disableAccountConfirm
              : t.settings.enableAccountConfirm
          }
          confirmLabel={
            toggleRow.account.isActive ? t.settings.disableAccount : t.settings.enableAccount
          }
          confirmTone={toggleRow.account.isActive ? "danger" : "accent"}
          busy={toggling}
          onCancel={() => setToggleRow(null)}
          onConfirm={() => void confirmToggleActive()}
        />
      ) : null}
    </div>
  );
}
