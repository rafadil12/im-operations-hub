"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiGetAbs } from "@/lib/apiClient";
import { localizedName, useLang } from "@/lib/i18n";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { SkeletonTable } from "@/components/ui/skeletons";
import type { PeopleDivision, PeopleResponse, PeopleRow } from "@/lib/user-management/types";

type QuickFilter = "all" | "accountNoEmployee" | "employeeNoAccount" | "pic";

const inputCls =
  "rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "px-3 py-2 text-xs text-text-muted";

function personName(row: PeopleRow, lang: "en" | "cn"): string {
  return localizedName({ name_en: row.nameEn, name_cn: row.nameCn }, lang);
}

function Badge({ tone, children }: { tone: "ok" | "off" | "muted"; children: ReactNode }) {
  const cls =
    tone === "ok"
      ? "bg-accent-soft text-text"
      : tone === "off"
        ? "border border-danger/40 text-danger"
        : "border border-border text-text-dim";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{children}</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border-subtle bg-bg/30 p-3">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-dim">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1 text-xs">
      <span className="text-text-dim">{label}</span>
      <span className="text-right text-text">{children}</span>
    </div>
  );
}

export function PeopleManager() {
  const { t, lang } = useLang();
  const { canManageAccounts, canViewOrganizationEmployees, canManageConfiguration } =
    useRoleAccess();
  const [rows, setRows] = useState<PeopleRow[]>([]);
  const [divisions, setDivisions] = useState<PeopleDivision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [divisionId, setDivisionId] = useState<number | null>(null);
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGetAbs<PeopleResponse>("/api/user-management/people");
      setRows(res.rows);
      setDivisions(res.divisions);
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

  useEffect(() => {
    if (selectedId == null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (divisionId != null && row.divisionId !== divisionId) return false;
      if (quick === "accountNoEmployee" && !(row.account && !row.employee)) return false;
      if (quick === "employeeNoAccount" && !(row.employee && !row.account)) return false;
      if (quick === "pic" && !row.pic.isPic) return false;
      if (!needle) return true;
      return [row.employeeNo, row.nameEn, row.nameCn].some((value) =>
        (value ?? "").toLowerCase().includes(needle)
      );
    });
  }, [rows, search, divisionId, quick]);

  const selected = useMemo(
    () => rows.find((row) => row.userId === selectedId) ?? null,
    [rows, selectedId]
  );

  const quickFilters: { id: QuickFilter; label: string }[] = [
    { id: "all", label: t.userManagement.filterAll },
    { id: "accountNoEmployee", label: t.userManagement.filterAccountNoEmployee },
    { id: "employeeNoAccount", label: t.userManagement.filterEmployeeNoAccount },
    { id: "pic", label: t.userManagement.filterPic },
  ];

  const divisionLabel = (row: PeopleRow) =>
    row.divisionId != null
      ? localizedName({ name_en: row.divisionNameEn, name_cn: row.divisionNameCn }, lang)
      : "-";

  const linkCls =
    "inline-flex rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text";

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-lg font-semibold text-text">{t.userManagement.peopleTitle}</h1>
        <p className="text-sm text-text-muted">{t.userManagement.peopleDesc}</p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          className={`${inputCls} w-64`}
          placeholder={t.userManagement.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={inputCls}
          value={divisionId ?? ""}
          onChange={(e) => setDivisionId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{t.userManagement.allDivisions}</option>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {localizedName({ name_en: d.nameEn, name_cn: d.nameCn }, lang)}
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
        {!loading ? (
          <span className="ml-auto text-xs text-text-dim">
            {filtered.length} {t.userManagement.peopleCount}
          </span>
        ) : null}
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
                <th className={th}>{t.settings.employeeNo}</th>
                <th className={th}>{t.userManagement.colPerson}</th>
                <th className={th}>{t.userManagement.colDivision}</th>
                <th className={th}>{t.userManagement.colAccount}</th>
                <th className={th}>{t.userManagement.colEmployee}</th>
                <th className={th}>{t.userManagement.colPic}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td className={`${td} py-8 text-center`} colSpan={6}>
                    {t.userManagement.peopleEmpty}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.userId}
                    tabIndex={0}
                    onClick={() => setSelectedId(row.userId)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedId(row.userId);
                      }
                    }}
                    className={[
                      "cursor-pointer border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/50",
                      selectedId === row.userId ? "bg-surface-hover/60" : "",
                    ].join(" ")}
                  >
                    <td className={`${td} text-text`}>{row.employeeNo ?? "-"}</td>
                    <td className={td}>{personName(row, lang)}</td>
                    <td className={td}>{divisionLabel(row)}</td>
                    <td className={td}>
                      {row.account ? (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <span>{row.account.roleName ?? t.userManagement.noRole}</span>
                          <Badge tone={row.account.isActive ? "ok" : "off"}>
                            {row.account.isActive
                              ? t.userManagement.accountActive
                              : t.userManagement.accountInactive}
                          </Badge>
                        </span>
                      ) : (
                        <Badge tone="muted">{t.userManagement.noAccount}</Badge>
                      )}
                    </td>
                    <td className={td}>
                      {row.employee ? (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <span>
                            {row.employee.positionId != null
                              ? localizedName(
                                  {
                                    name_en: row.employee.positionNameEn,
                                    name_cn: row.employee.positionNameCn,
                                  },
                                  lang
                                )
                              : "-"}
                          </span>
                          {row.employee.employmentStatus ? (
                            <Badge tone="muted">{row.employee.employmentStatus}</Badge>
                          ) : null}
                        </span>
                      ) : (
                        <Badge tone="muted">{t.userManagement.noEmployee}</Badge>
                      )}
                    </td>
                    <td className={td}>
                      {row.pic.isPic ? (
                        <Badge tone="ok">{t.userManagement.isPic}</Badge>
                      ) : (
                        <span className="text-text-dim">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30"
            onClick={() => setSelectedId(null)}
            aria-hidden
          />
          <aside
            role="dialog"
            aria-label={personName(selected, lang)}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-surface shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">
                  {personName(selected, lang)}
                </p>
                <p className="truncate text-xs text-text-muted">
                  {[selected.employeeNo, divisionLabel(selected)]
                    .filter((value) => value && value !== "-")
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-md border border-border px-2.5 py-1 text-xs text-text-muted hover:bg-surface-hover hover:text-text"
              >
                {t.userManagement.closePanel}
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <Section title={t.userManagement.accountSection}>
                {selected.account ? (
                  <>
                    <Field label={t.userManagement.role}>
                      {selected.account.roleName ?? t.userManagement.noRole}
                    </Field>
                    <Field label={t.settings.active}>
                      <Badge tone={selected.account.isActive ? "ok" : "off"}>
                        {selected.account.isActive
                          ? t.userManagement.accountActive
                          : t.userManagement.accountInactive}
                      </Badge>
                    </Field>
                  </>
                ) : (
                  <p className="text-xs text-text-muted">{t.userManagement.noAccount}</p>
                )}
                {canManageAccounts ? (
                  <div className="mt-2">
                    <Link href="/user-management/accounts" className={linkCls}>
                      {t.userManagement.manageInAccounts}
                    </Link>
                  </div>
                ) : null}
              </Section>

              <Section title={t.userManagement.employeeSection}>
                {selected.employee ? (
                  <>
                    <Field label={t.userManagement.position}>
                      {selected.employee.positionId != null
                        ? localizedName(
                            {
                              name_en: selected.employee.positionNameEn,
                              name_cn: selected.employee.positionNameCn,
                            },
                            lang
                          )
                        : "-"}
                    </Field>
                    <Field label={t.userManagement.employmentStatus}>
                      {selected.employee.employmentStatus ?? "-"}
                    </Field>
                    <Field label={t.userManagement.employmentType}>
                      {selected.employee.employmentType ?? "-"}
                    </Field>
                    <Field label={t.userManagement.flagSchedule}>
                      {selected.employee.includeInSchedule ? t.common.yes : t.common.no}
                    </Field>
                    <Field label={t.userManagement.flagAttendance}>
                      {selected.employee.includeInAttendance ? t.common.yes : t.common.no}
                    </Field>
                    <Field label={t.userManagement.flagOrgChart}>
                      {selected.employee.showInOrgChart ? t.common.yes : t.common.no}
                    </Field>
                    <Field label={t.userManagement.flagDirectory}>
                      {selected.employee.showInDirectory ? t.common.yes : t.common.no}
                    </Field>
                  </>
                ) : (
                  <p className="text-xs text-text-muted">{t.userManagement.noEmployee}</p>
                )}
                {canViewOrganizationEmployees ? (
                  <div className="mt-2">
                    <Link href="/user-management/employees" className={linkCls}>
                      {t.userManagement.manageInEmployees}
                    </Link>
                  </div>
                ) : null}
              </Section>

              <Section title={t.userManagement.picSection}>
                {selected.pic.isPic ? (
                  <>
                    <Field label={t.userManagement.colPic}>
                      <Badge tone="ok">{t.userManagement.isPic}</Badge>
                    </Field>
                    <Field label={t.userManagement.colDivision}>
                      {selected.pic.divisionId != null
                        ? localizedName(
                            {
                              name_en: selected.pic.divisionNameEn,
                              name_cn: selected.pic.divisionNameCn,
                            },
                            lang
                          )
                        : "-"}
                    </Field>
                  </>
                ) : (
                  <p className="text-xs text-text-muted">{t.userManagement.notPic}</p>
                )}
                {canManageConfiguration ? (
                  <div className="mt-2">
                    <Link href="/user-management/pic" className={linkCls}>
                      {t.userManagement.manageInPic}
                    </Link>
                  </div>
                ) : null}
              </Section>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
