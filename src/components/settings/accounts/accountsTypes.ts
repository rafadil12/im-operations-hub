export type RoleOption = {
  id: number;
  name: string;
  description: string | null;
  permissionIds: number[];
};

export type DivisionOption = {
  id: number;
  nameEn: string | null;
  nameCn: string | null;
};

export type PositionOption = {
  id: number;
  nameEn: string;
  nameCn: string | null;
  divisionId: number | null;
};

export type ManagerOption = {
  userId: number;
  employeeNo: string | null;
  nameEn: string | null;
  nameCn: string | null;
  positionNameEn: string | null;
  divisionId: number | null;
};

export type AccountRow = {
  id: number;
  userId: number;
  employeeNo: string | null;
  nameEn: string | null;
  nameCn: string | null;
  divisionId: number | null;
  divisionNameEn: string | null;
  divisionNameCn: string | null;
  isActive: boolean;
  isDailyOperationPic: boolean;
  roleId: number | null;
  roleName: string | null;
};

export type EmploymentStatus = "Active" | "On Leave" | "Inactive" | "Resigned";
export type EmploymentType = "Permanent" | "Contract" | "Probation" | "Intern" | "Outsource";

/** Form choices. Other stored values still show in Edit so they are not overwritten silently. */
export const EMPLOYMENT_STATUSES: EmploymentStatus[] = ["Active", "Inactive"];

export const EMPLOYMENT_TYPES: EmploymentType[] = [
  "Permanent",
  "Contract",
  "Probation",
  "Intern",
  "Outsource",
];

export const accountsInputCls =
  "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-xs text-text outline-none transition-colors placeholder:text-text-dim focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:bg-bg/40 disabled:text-text-muted";
export const accountsLabelCls =
  "mb-1.5 block text-[10px] font-semibold tracking-wide text-text";
export const accountsSectionTitleCls =
  "mb-0 text-[10px] font-bold uppercase tracking-[0.14em] text-text-dim";
export const accountsTh =
  "px-3 py-3 text-left text-[10px] font-semibold uppercase tracking-wide text-text-dim";
export const accountsTd = "px-3 py-1.5 text-xs text-text-muted";

export function personInitials(nameEn: string | null, nameCn: string | null, employeeNo: string | null) {
  const source = (nameEn || nameCn || employeeNo || "?").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
