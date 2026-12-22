"use client";

import type { ReactNode } from "react";
import {
  Briefcase,
  Building2,
  Check,
  IdCard,
  KeyRound,
  Save,
  Sparkles,
  UserPlus,
  UserRound,
} from "lucide-react";
import { isProtectedAccountEmployeeNo } from "@/lib/auth/access";
import { localizedName, type Dict } from "@/lib/i18n";
import {
  isEligibleReportsToCandidate,
  positionHasReportsTo,
  resolveReportsToAfterPositionChange,
} from "@/lib/organization/reportsToOptions";
import { Modal } from "@/components/ui/Modal";
import type {
  AccountRow,
  DivisionOption,
  EmploymentStatus,
  EmploymentType,
  ManagerOption,
  PositionOption,
  RoleOption,
} from "./accountsTypes";
import {
  EMPLOYMENT_STATUSES,
  EMPLOYMENT_TYPES,
  accountsInputCls as inputCls,
  accountsLabelCls as labelCls,
  accountsSectionTitleCls as sectionTitleCls,
} from "./accountsTypes";

export type UnifiedFormState = {
  employeeNo: string;
  nameEn: string;
  nameCn: string;
  divisionId: number | null;
  positionId: number | null;
  managerId: number | null;
  workLocation: string;
  employmentType: EmploymentType;
  joinDate: string;
  employmentStatus: EmploymentStatus;
  includeInSchedule: boolean;
  includeInAttendance: boolean;
  showInOrgChart: boolean;
  showInDirectory: boolean;
  roleId: number | null;
  isActive: boolean;
  isDailyOperationPic: boolean;
  password: string;
  confirmPassword: string;
};

type EditTab = "login" | "employee";

type Props = {
  t: Dict;
  lang: "en" | "cn";
  mode: "add" | "edit";
  editRow: AccountRow | null;
  editTab: EditTab;
  onEditTabChange: (tab: EditTab) => void;
  form: UnifiedFormState;
  setForm: (patch: Partial<UnifiedFormState>) => void;
  assignableRoles: RoleOption[];
  divisions: DivisionOption[];
  positions: PositionOption[];
  managers: ManagerOption[];
  formError: string | null;
  temporaryPassword: string | null;
  saving: boolean;
  displayName: (row: AccountRow) => string;
  onClose: () => void;
  onSubmit: (generateTemporaryPassword: boolean) => void;
};

function RequiredMark() {
  return <span className="text-rose-500"> *</span>;
}

function FlagCheck({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-bg/30 px-3 py-2.5 text-xs text-text"
      htmlFor={id}
    >
      <input
        id={id}
        type="checkbox"
        className="h-4 w-4 rounded border-border text-accent accent-[var(--accent)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function SectionCard({
  icon,
  title,
  action,
  children,
}: {
  icon?: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className={sectionTitleCls + " mb-0"}>{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function AccountFormModal({
  t,
  lang,
  mode,
  editRow,
  editTab,
  onEditTabChange,
  form,
  setForm,
  assignableRoles,
  divisions,
  positions,
  managers,
  formError,
  temporaryPassword,
  saving,
  displayName,
  onClose,
  onSubmit,
}: Props) {
  const locked = Boolean(temporaryPassword);
  const protectedEdit = Boolean(editRow && isProtectedAccountEmployeeNo(editRow.employeeNo));
  const isAdd = mode === "add";
  const showLogin = isAdd || editTab === "login";
  const showEmployee = isAdd || editTab === "employee";
  const selectedPosition = positions.find((position) => position.id === form.positionId) ?? null;
  const selectedPositionName = selectedPosition?.nameEn ?? null;
  // Reports To is only shown once a position is chosen (and never for GM).
  const showReportsTo =
    selectedPositionName !== null && positionHasReportsTo(selectedPositionName);
  // Division can be left as Management (null) while the position belongs to a
  // division. Fall back to the position's division so the same-division rule
  // still finds the right Staff for a Technician.
  const effectiveDivisionId = form.divisionId ?? selectedPosition?.divisionId ?? null;
  const employeeUserId = editRow?.userId ?? null;
  const reportsToCandidates = managers.filter(
    (manager) =>
      manager.userId !== employeeUserId &&
      isEligibleReportsToCandidate(
        {
          userId: manager.userId,
          positionNameEn: manager.positionNameEn,
          divisionId: manager.divisionId,
        },
        selectedPositionName,
        effectiveDivisionId,
      ),
  );

  const applyPosition = (positionId: number | null) => {
    const nextPosition = positions.find((position) => position.id === positionId) ?? null;
    setForm({
      positionId,
      managerId: resolveReportsToAfterPositionChange({
        positionNameEn: nextPosition?.nameEn ?? null,
        currentManagerId: form.managerId,
        employeeUserId,
        employeeDivisionId: form.divisionId ?? nextPosition?.divisionId ?? null,
        candidates: managers.map((manager) => ({
          userId: manager.userId,
          positionNameEn: manager.positionNameEn,
          divisionId: manager.divisionId,
        })),
      }),
    });
  };

  const applyDivision = (divisionId: number | null) => {
    setForm({
      divisionId,
      managerId: resolveReportsToAfterPositionChange({
        positionNameEn: selectedPositionName,
        currentManagerId: form.managerId,
        employeeUserId,
        employeeDivisionId: divisionId ?? selectedPosition?.divisionId ?? null,
        candidates: managers.map((manager) => ({
          userId: manager.userId,
          positionNameEn: manager.positionNameEn,
          divisionId: manager.divisionId,
        })),
      }),
    });
  };

  const headerTitle = isAdd ? (
    <div className="flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600">
        <UserPlus size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-text">{t.settings.addAccountEmployee}</p>
        <p className="mt-0.5 text-[11px] font-normal text-text-muted">{t.settings.addUnifiedDesc}</p>
      </div>
    </div>
  ) : (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-sky-600">
        {t.settings.editUnifiedTitle}
      </p>
      <p className="mt-1 text-sm font-semibold text-text">
        {editRow ? `${editRow.employeeNo ?? "—"} • ${displayName(editRow)}` : t.common.edit}
      </p>
    </div>
  );

  return (
    <Modal
      title={headerTitle}
      size="md"
      onClose={onClose}
      closeDisabled={locked && saving}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover"
          >
            {temporaryPassword ? t.common.close : t.common.cancel}
          </button>
          {!temporaryPassword ? (
            <button
              type="button"
              onClick={() => onSubmit(false)}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAdd ? <Check size={16} /> : <Save size={16} />}
              {saving
                ? t.common.loading
                : isAdd
                  ? t.settings.saveEmployeeAccount
                  : t.common.save}
            </button>
          ) : null}
        </>
      }
    >
      <div className="mx-auto grid w-full max-w-2xl max-h-[69vh] grid-cols-1 gap-4 overflow-y-auto pr-1">
        {formError ? (
          <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
            {formError}
          </p>
        ) : null}

        {!isAdd ? (
          <div className="flex gap-1 border-b border-border-subtle">
            <button
              type="button"
              onClick={() => onEditTabChange("login")}
              className={[
                "inline-flex flex-1 cursor-pointer items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors",
                editTab === "login"
                  ? "border-accent text-accent"
                  : "border-transparent text-text-muted hover:text-text",
              ].join(" ")}
            >
              <KeyRound size={15} />
              {t.settings.tabLoginSecurity}
            </button>
            <button
              type="button"
              onClick={() => onEditTabChange("employee")}
              className={[
                "inline-flex flex-1 cursor-pointer items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors",
                editTab === "employee"
                  ? "border-accent text-accent"
                  : "border-transparent text-text-muted hover:text-text",
              ].join(" ")}
            >
              <IdCard size={15} />
              {t.settings.tabEmployeeOrg}
            </button>
          </div>
        ) : null}

        {showEmployee ? (
          <>
            <SectionCard
              icon={<UserRound size={14} className="text-violet-500" />}
              title={`1. ${t.settings.personalInformation}`}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="ua-employee-no">
                    {t.settings.employeeNo}
                    {isAdd ? <RequiredMark /> : null}
                  </label>
                  {isAdd ? (
                    <input
                      id="ua-employee-no"
                      className={inputCls}
                      placeholder="e.g. 62000001"
                      value={form.employeeNo}
                      disabled={locked}
                      onChange={(e) => setForm({ employeeNo: e.target.value })}
                    />
                  ) : (
                    <p className="rounded-lg border border-border-subtle bg-bg/40 px-3 py-2.5 text-xs text-text">
                      {editRow?.employeeNo ?? "-"}
                    </p>
                  )}
                </div>
                <div>
                  <label className={labelCls} htmlFor="ua-division">
                    {t.settings.division}
                  </label>
                  <select
                    id="ua-division"
                    className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                    value={form.divisionId ?? ""}
                    disabled={locked}
                    onChange={(e) =>
                      applyDivision(e.target.value ? Number(e.target.value) : null)
                    }
                  >
                    <option value="">{t.settings.noDivision}</option>
                    {divisions.map((division) => (
                      <option key={division.id} value={division.id}>
                        {localizedName(
                          { name_en: division.nameEn, name_cn: division.nameCn },
                          lang,
                        )}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="ua-name-en">
                    {t.settings.fullName}
                    <RequiredMark />
                  </label>
                  <input
                    id="ua-name-en"
                    className={inputCls}
                    placeholder="e.g. John Doe"
                    value={form.nameEn}
                    disabled={locked || !isAdd}
                    onChange={(e) => setForm({ nameEn: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="ua-name-cn">
                    {t.settings.chineseName}
                    <span className="text-danger"> *</span>
                  </label>
                  <input
                    id="ua-name-cn"
                    className={inputCls}
                    placeholder="e.g. 约翰"
                    value={form.nameCn}
                    disabled={locked || !isAdd}
                    onChange={(e) => setForm({ nameCn: e.target.value })}
                  />
                </div>
                {!isAdd ? (
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor="ua-location-edit">
                      {t.settings.workLocation}
                    </label>
                    <input
                      id="ua-location-edit"
                      className={inputCls}
                      placeholder="e.g. Office / Plant 1"
                      value={form.workLocation}
                      disabled={locked}
                      onChange={(e) => setForm({ workLocation: e.target.value })}
                    />
                  </div>
                ) : null}
              </div>
            </SectionCard>

            <SectionCard
              icon={<Building2 size={14} className="text-sky-500" />}
              title={`2. ${t.settings.organizationEmployment}`}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="ua-position">
                    {t.userManagement.position}
                    <RequiredMark />
                  </label>
                  <select
                    id="ua-position"
                    className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                    value={form.positionId ?? ""}
                    disabled={locked}
                    onChange={(e) =>
                      applyPosition(e.target.value ? Number(e.target.value) : null)
                    }
                  >
                    <option value="">{t.settings.selectPosition}</option>
                    {positions.map((position) => (
                      <option key={position.id} value={position.id}>
                        {localizedName(
                          { name_en: position.nameEn, name_cn: position.nameCn },
                          lang,
                        )}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="ua-employee-status">
                    {t.settings.employeeStatus}
                  </label>
                  <select
                    id="ua-employee-status"
                    className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                    value={form.employmentStatus}
                    disabled={locked}
                    onChange={(e) =>
                      setForm({ employmentStatus: e.target.value as EmploymentStatus })
                    }
                  >
                    {!EMPLOYMENT_STATUSES.includes(form.employmentStatus) ? (
                      <option value={form.employmentStatus}>{form.employmentStatus}</option>
                    ) : null}
                    {EMPLOYMENT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                {showReportsTo ? (
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor="ua-manager">
                      {t.settings.reportsTo}
                    </label>
                    <select
                      id="ua-manager"
                      className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                      value={form.managerId ?? ""}
                      disabled={locked}
                      onChange={(e) =>
                        setForm({ managerId: e.target.value ? Number(e.target.value) : null })
                      }
                    >
                      <option value="">{t.settings.noReportsTo}</option>
                      {reportsToCandidates.map((manager) => (
                        <option key={manager.userId} value={manager.userId}>
                          {`${manager.employeeNo ?? ""} — ${
                            lang === "cn"
                              ? manager.nameCn || manager.nameEn || "-"
                              : manager.nameEn || manager.nameCn || "-"
                          }`}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div>
                  <label className={labelCls} htmlFor="ua-employment-type">
                    {t.settings.employmentTypeLabel}
                  </label>
                  <select
                    id="ua-employment-type"
                    className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                    value={form.employmentType}
                    disabled={locked}
                    onChange={(e) =>
                      setForm({ employmentType: e.target.value as EmploymentType })
                    }
                  >
                    {EMPLOYMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="ua-join-date">
                    {t.settings.joinDate}
                  </label>
                  <input
                    id="ua-join-date"
                    type="date"
                    className={inputCls}
                    value={form.joinDate}
                    disabled={locked}
                    onChange={(e) => setForm({ joinDate: e.target.value })}
                  />
                </div>
                {isAdd ? (
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor="ua-location">
                      {t.settings.workLocation}
                    </label>
                    <input
                      id="ua-location"
                      className={inputCls}
                      placeholder="e.g. Office / Plant 1"
                      value={form.workLocation}
                      disabled={locked}
                      onChange={(e) => setForm({ workLocation: e.target.value })}
                    />
                  </div>
                ) : null}
              </div>
            </SectionCard>

            <SectionCard
              icon={<Briefcase size={14} className="text-amber-500" />}
              title={t.settings.scheduleVisibility}
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FlagCheck
                  id="ua-flag-schedule"
                  label={t.userManagement.flagSchedule}
                  checked={form.includeInSchedule}
                  disabled={locked}
                  onChange={(v) => setForm({ includeInSchedule: v })}
                />
                <FlagCheck
                  id="ua-flag-attendance"
                  label={t.userManagement.flagAttendance}
                  checked={form.includeInAttendance}
                  disabled={locked}
                  onChange={(v) => setForm({ includeInAttendance: v })}
                />
                <FlagCheck
                  id="ua-flag-org"
                  label={t.userManagement.flagOrgChart}
                  checked={form.showInOrgChart}
                  disabled={locked}
                  onChange={(v) => setForm({ showInOrgChart: v })}
                />
                <FlagCheck
                  id="ua-flag-directory"
                  label={t.userManagement.flagDirectory}
                  checked={form.showInDirectory}
                  disabled={locked}
                  onChange={(v) => setForm({ showInDirectory: v })}
                />
              </div>
            </SectionCard>
          </>
        ) : null}

        {showLogin ? (
          <SectionCard
            icon={<KeyRound size={14} className="text-sky-500" />}
            title={isAdd ? `3. ${t.settings.loginAndPic}` : t.settings.loginAndPic}
          >
            {!isAdd && editRow ? (
              <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className={labelCls}>{t.settings.employeeNo}</p>
                  <p className="rounded-lg border border-border-subtle bg-bg/40 px-3 py-2.5 text-xs font-medium text-text">
                    {editRow.employeeNo ?? "-"}
                  </p>
                </div>
                <div>
                  <p className={labelCls}>{t.settings.accountName}</p>
                  <p className="rounded-lg border border-border-subtle bg-bg/40 px-3 py-2.5 text-xs font-medium text-text">
                    {displayName(editRow)}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="ua-role">
                  {t.settings.systemRole}
                </label>
                <select
                  id="ua-role"
                  className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                  value={form.roleId ?? ""}
                  disabled={locked || protectedEdit}
                  onChange={(e) =>
                    setForm({ roleId: e.target.value ? Number(e.target.value) : null })
                  }
                >
                  <option value="">{t.common.none}</option>
                  {assignableRoles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="ua-pic">
                  {t.settings.dailyOperationPic}
                </label>
                <select
                  id="ua-pic"
                  className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
                  value={form.isDailyOperationPic ? "1" : "0"}
                  disabled={
                    locked ||
                    protectedEdit ||
                    (!isAdd && !form.isActive) ||
                    Boolean(isAdd && isProtectedAccountEmployeeNo(form.employeeNo.trim() || null))
                  }
                  onChange={(e) => setForm({ isDailyOperationPic: e.target.value === "1" })}
                >
                  <option value="0">{t.dailyOp.picOff}</option>
                  <option value="1">{t.dailyOp.picOn}</option>
                </select>
              </div>
            </div>

            <div className="mt-4 border-t border-border-subtle pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                {isAdd ? <span /> : (
                  <p className="text-xs font-medium text-text">{t.settings.resetPassword}</p>
                )}
                {!temporaryPassword ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onSubmit(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-medium text-text-muted hover:bg-surface-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Sparkles size={12} />
                    {t.settings.generateTemporaryPassword}
                  </button>
                ) : null}
              </div>

              {temporaryPassword ? (
                <div className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-3 text-xs text-text">
                  <p className="mb-2 font-medium">{t.settings.temporaryPasswordShown}</p>
                  <code className="block break-all rounded bg-bg/60 px-2 py-1.5 font-mono text-sm text-text">
                    {temporaryPassword}
                  </code>
                  <p className="mt-2 text-[11px] text-text-dim">{t.settings.temporaryPasswordHint}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {!isAdd ? (
                    <p className="sm:col-span-2 text-[11px] text-text-dim">
                      {t.settings.passwordOptionalHint}
                    </p>
                  ) : null}
                  <div>
                    <label className={labelCls} htmlFor="ua-password">
                      {isAdd ? t.settings.initialPassword : t.settings.newPassword}
                      {isAdd ? <RequiredMark /> : null}
                    </label>
                    <input
                      id="ua-password"
                      type="password"
                      autoComplete="new-password"
                      className={inputCls}
                      value={form.password}
                      onChange={(e) => setForm({ password: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="ua-confirm-password">
                      {t.settings.confirmPassword}
                      {isAdd ? <RequiredMark /> : null}
                    </label>
                    <input
                      id="ua-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      className={inputCls}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ confirmPassword: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        ) : null}
      </div>
    </Modal>
  );
}
