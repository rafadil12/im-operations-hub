"use client";

import { localizedName, type Dict } from "@/lib/i18n";
import { Modal } from "@/components/ui/Modal";
import type { PeopleRow } from "@/lib/user-management/types";
import { accountsLabelCls as labelCls } from "./accountsTypes";

type Props = {
  t: Dict;
  lang: "en" | "cn";
  row: PeopleRow;
  onClose: () => void;
  onEdit?: () => void;
  onDeleteEmployeeOrg: () => void;
  canDeleteEmployeeOrg: boolean;
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <p className="text-sm text-text">{value || "-"}</p>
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

  return (
    <Modal
      title={t.settings.accountsProfile}
      subtitle={personName}
      size="lg"
      onClose={onClose}
      footer={
        <>
          {canDeleteEmployeeOrg ? (
            <button
              type="button"
              onClick={onDeleteEmployeeOrg}
              className="mr-auto rounded-md border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/10"
            >
              {t.common.delete}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-hover hover:text-text"
          >
            {t.common.close}
          </button>
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              {t.settings.editUnified}
            </button>
          ) : null}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5">
        <section>
          <h3 className="mb-3 border-b border-border-subtle pb-2 text-sm font-semibold text-text">
            {t.settings.personalInformation}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t.settings.employeeNo} value={row.employeeNo ?? "-"} />
            <Field label={t.settings.division} value={divisionName} />
            <Field label={t.settings.fullName} value={row.nameEn ?? "-"} />
            <Field label={t.settings.chineseName} value={row.nameCn ?? "-"} />
          </div>
        </section>

        <section>
          <h3 className="mb-3 border-b border-border-subtle pb-2 text-sm font-semibold text-text">
            {t.settings.organizationEmployment}
          </h3>
          {row.employee ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t.userManagement.position} value={positionName} />
              <Field label={t.settings.reportsTo} value={managerName} />
              <Field
                label={t.settings.workLocation}
                value={row.employee.workLocation ?? "-"}
              />
              <Field
                label={t.settings.employmentTypeLabel}
                value={row.employee.employmentType ?? "-"}
              />
              <Field label={t.settings.joinDate} value={row.employee.joinDate ?? "-"} />
              <Field
                label={t.settings.employeeStatus}
                value={row.employee.employmentStatus ?? "-"}
              />
              <Field
                label={t.userManagement.flagSchedule}
                value={row.employee.includeInSchedule ? t.settings.yes : t.settings.no}
              />
              <Field
                label={t.userManagement.flagAttendance}
                value={row.employee.includeInAttendance ? t.settings.yes : t.settings.no}
              />
              <Field
                label={t.userManagement.flagOrgChart}
                value={row.employee.showInOrgChart ? t.settings.yes : t.settings.no}
              />
              <Field
                label={t.userManagement.flagDirectory}
                value={row.employee.showInDirectory ? t.settings.yes : t.settings.no}
              />
            </div>
          ) : (
            <p className="text-xs text-text-dim">{t.userManagement.noEmployee}</p>
          )}
        </section>

        <section>
          <h3 className="mb-3 border-b border-border-subtle pb-2 text-sm font-semibold text-text">
            {t.settings.loginAndPic}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={t.settings.systemRole}
              value={row.account?.roleName ?? t.userManagement.noRole}
            />
            <Field
              label={t.settings.loginAccountActive}
              value={
                row.account
                  ? row.account.isActive
                    ? t.settings.loginAccountEnabled
                    : t.userManagement.accountInactive
                  : t.settings.loginAccountMissing
              }
            />
            <Field
              label={t.settings.dailyOperationPic}
              value={row.pic.isPic ? t.userManagement.isPic : t.settings.noPicAssigned}
            />
          </div>
        </section>

        {canDeleteEmployeeOrg ? (
          <p className="text-[11px] text-text-dim">{t.settings.deleteEmployeeOrg}</p>
        ) : null}
      </div>
    </Modal>
  );
}
