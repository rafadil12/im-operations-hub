"use client";

import type { ReactNode } from "react";
import { Building2, KeyRound } from "lucide-react";
import { localizedName, type Dict } from "@/lib/i18n";
import { Modal } from "@/components/ui/Modal";
import type { PeopleRow } from "@/lib/user-management/types";
import { personInitials } from "./accountsTypes";

type Props = {
  t: Dict;
  lang: "en" | "cn";
  row: PeopleRow;
  onClose: () => void;
  onEdit?: () => void;
  onDeleteEmployeeOrg: () => void;
  canDeleteEmployeeOrg: boolean;
};

function KvRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border-subtle/70 py-2.5 last:border-0">
      <span className="text-xs text-text-muted">{label}</span>
      <span className="max-w-[60%] text-right text-sm font-medium text-text">{value}</span>
    </div>
  );
}

export function AccountProfileModal({
  t,
  lang,
  row,
  onClose,
  onEdit,
  onDeleteEmployeeOrg,
  canDeleteEmployeeOrg,
}: Props) {
  const personName = localizedName({ name_en: row.nameEn, name_cn: row.nameCn }, lang);
  const initials = personInitials(row.nameEn, row.nameCn, row.employeeNo);
  const divisionName =
    row.divisionId != null
      ? localizedName(
          { name_en: row.divisionNameEn, name_cn: row.divisionNameCn },
          lang,
        )
      : t.settings.noDivision;
  const positionName = row.employee
    ? localizedName(
        {
          name_en: row.employee.positionNameEn,
          name_cn: row.employee.positionNameCn,
        },
        lang,
      )
    : "-";
  const managerName = row.employee?.managerId
    ? `${row.employee.managerEmployeeNo ?? ""} — ${localizedName(
        {
          name_en: row.employee.managerNameEn,
          name_cn: row.employee.managerNameCn,
        },
        lang,
      )}`
    : "-";
  const employmentActive = row.employee?.employmentStatus?.toLowerCase() === "active";

  return (
    <Modal
      title={
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-sky-600">
            {t.settings.accountsProfile}
            <span className="ml-2 font-medium tracking-normal text-text-dim">
              • ID: {row.employeeNo ?? "—"}
            </span>
          </p>
        </div>
      }
      size="md"
      onClose={onClose}
      footer={
        <div className="flex w-full gap-2">
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="flex-1 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
            >
              {t.settings.editUnified}
            </button>
          ) : null}
          {row.employee && row.employeeNo !== "SUPERADMIN" ? (
            <button
              type="button"
              onClick={onDeleteEmployeeOrg}
              disabled={!canDeleteEmployeeOrg}
              title={
                canDeleteEmployeeOrg
                  ? t.settings.deleteEmployeeOrg
                  : "Active employees cannot be deleted. Change status to Inactive first."
              }
              className="flex-1 rounded-lg border border-rose-400/60 bg-surface px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.common.delete}
            </button>
          ) : null}
          {!onEdit && !(row.employee && row.employeeNo !== "SUPERADMIN") ? (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text-muted hover:bg-surface-hover"
            >
              {t.common.close}
            </button>
          ) : null}
        </div>
      }
    >
      <div className="mx-auto grid w-full max-w-lg grid-cols-1 gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-bg/50 p-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sm font-bold text-sky-700">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-base font-semibold text-text">{personName}</p>
              {row.employee?.employmentStatus ? (
                <span
                  className={[
                    "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                    employmentActive
                      ? "bg-emerald-500/15 text-emerald-700"
                      : "bg-rose-500/15 text-rose-700",
                  ].join(" ")}
                >
                  {row.employee.employmentStatus}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-sm font-medium text-sky-600">{row.employeeNo ?? "-"}</p>
            <p className="mt-0.5 truncate text-xs text-text-muted">
              {positionName}
              {row.nameCn ? ` • ${row.nameCn}` : ""}
            </p>
          </div>
          <span
            className={[
              "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium",
              row.pic.isPic
                ? "bg-violet-500/15 text-violet-700"
                : "bg-bg text-text-dim ring-1 ring-border",
            ].join(" ")}
          >
            {row.pic.isPic ? t.userManagement.isPic : t.settings.noPicAssigned}
          </span>
        </div>

        <section className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="mb-2 flex items-center gap-2">
            <KeyRound size={14} className="text-sky-500" />
            <h3 className="text-sm font-semibold text-text">{t.settings.loginAndPic}</h3>
          </div>
          <KvRow
            label={t.settings.loginAccountActive}
            value={
              row.account
                ? row.account.isActive
                  ? t.settings.loginAccountEnabled
                  : t.userManagement.accountInactive
                : t.settings.loginAccountMissing
            }
          />
          <KvRow
            label={t.settings.systemRole}
            value={row.account?.roleName ?? t.userManagement.noRole}
          />
          <KvRow
            label={t.userManagement.accountActive}
            value={
              row.account ? (
                <span
                  className={[
                    "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                    row.account.isActive
                      ? "bg-emerald-500/15 text-emerald-700"
                      : "bg-rose-500/15 text-rose-700",
                  ].join(" ")}
                >
                  {row.account.isActive
                    ? t.userManagement.accountActive
                    : t.userManagement.accountInactive}
                </span>
              ) : (
                "-"
              )
            }
          />
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="mb-2 flex items-center gap-2">
            <Building2 size={14} className="text-violet-500" />
            <h3 className="text-sm font-semibold text-text">
              {t.settings.organizationEmployment}
            </h3>
          </div>
          {row.employee ? (
            <>
              <KvRow label={t.settings.division} value={divisionName} />
              <KvRow label={t.userManagement.position} value={positionName} />
              <KvRow label={t.settings.reportsTo} value={managerName} />
              <KvRow
                label={t.settings.workLocation}
                value={row.employee.workLocation ?? "-"}
              />
              <KvRow
                label={t.settings.employmentTypeLabel}
                value={row.employee.employmentType ?? "-"}
              />
              <KvRow label={t.settings.joinDate} value={row.employee.joinDate ?? "-"} />
            </>
          ) : (
            <p className="py-2 text-xs text-text-dim">{t.userManagement.noEmployee}</p>
          )}
        </section>

        {canDeleteEmployeeOrg ? (
          <p className="text-[11px] text-text-dim">{t.settings.deleteEmployeeOrg}</p>
        ) : null}
      </div>
    </Modal>
  );
}
