"use client";

import type { ModuleCardData } from "@/data/overview";
import { StatPill } from "@/components/ui/StatPill";
import { getDict, useLang } from "@/lib/i18n";
import { divisionColor } from "@/lib/training/copy";
import { hasSyntheticCompanyRoot, OrgChartView } from "./OrgChartView";

type DepartmentPerfItem = NonNullable<ModuleCardData["departmentPerformance"]>[number];

function departmentAccentColor(name: string): string {
  if (/logistics|物流/i.test(name)) return divisionColor("Intelligent Logistics");
  if (/^IT$|信息技术/i.test(name)) return divisionColor("IT");
  if (/^MES$/i.test(name)) return divisionColor("MES");
  return divisionColor(name);
}

function DepartmentRateBar({
  item,
  index,
  lang,
}: {
  item: DepartmentPerfItem;
  index: number;
  lang: "en" | "cn";
}) {
  const leaveTotal = item.leave + item.mc + item.upl;
  const scored = item.present + leaveTotal + item.absent;
  const dotColor = departmentAccentColor(item.department);

  const subline =
    lang === "cn"
      ? `${item.employees}人 · 出勤 ${item.present} · 请假 ${leaveTotal} · 缺勤 ${item.absent}`
      : `${item.employees} staff · ${item.present} present · ${leaveTotal} leave · ${item.absent} absent`;

  const tooltip =
    lang === "cn"
      ? `${item.department} — 员工 ${item.employees}，出勤 ${item.present}，年假 ${item.leave}，病假 ${item.mc}，外出 ${item.upl}，缺勤 ${item.absent}`
      : `${item.department} — ${item.employees} staff, ${item.present} present, AL ${item.leave}, MC ${item.mc}, UPL ${item.upl}, Absent ${item.absent}`;

  const barTone =
    scored === 0
      ? "bg-border"
      : item.attendanceRate >= 90
        ? "bg-emerald-500"
        : item.attendanceRate >= 70
          ? "bg-amber-500"
          : "bg-rose-500";

  return (
    <div title={tooltip}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: dotColor }}
            aria-hidden
          />
          <span className="truncate text-[11px] font-semibold text-text">{item.department}</span>
        </div>
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-text">
          {scored === 0 ? "—" : `${item.attendanceRate.toFixed(1)}%`}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-bg">
        <div
          className={`h-full rounded-full transition-all ${barTone}`}
          style={{
            width: `${scored === 0 ? 0 : Math.min(Math.max(item.attendanceRate, 0), 100)}%`,
            animationDelay: `${index * 0.08}s`,
          }}
        />
      </div>

      <p className="mt-1 truncate text-[10px] tabular-nums text-text-dim">{subline}</p>
    </div>
  );
}

export function OrganizationBody({
  data,
  expanded = false,
}: {
  data: ModuleCardData;
  expanded?: boolean;
}) {
  const { lang } = useLang();
  const t = getDict(lang);
  const chart = data.orgChart;
  const departments = data.departmentPerformance ?? [];
  const stats = data.stats ?? [];

  if (!chart && !departments.length && !stats.length) {
    return null;
  }

  const showRightColumn = stats.length > 0 || departments.length > 0;
  const totalScored = departments.reduce(
    (sum, d) => sum + d.present + d.leave + d.mc + d.upl + d.absent,
    0
  );
  const totals = departments.reduce(
    (acc, d) => ({
      al: acc.al + d.leave,
      mc: acc.mc + d.mc,
      upl: acc.upl + d.upl,
      absent: acc.absent + d.absent,
    }),
    { al: 0, mc: 0, upl: 0, absent: 0 }
  );

  return (
    <div
      className={[
        "grid min-h-0 flex-1 grid-cols-1 items-stretch gap-4",
        showRightColumn ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "",
      ].join(" ")}
    >
      {chart ? (
        <section className="flex min-h-0 min-w-0 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3.5">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h4 className="text-xs font-semibold text-text">{t.dashboard.orgTree}</h4>
              {!hasSyntheticCompanyRoot(chart) && chart.company ? (
                <span className="truncate text-[11px] text-text-dim">
                  · {chart.company}
                </span>
              ) : null}
            </div>
            {!expanded && chart.nodes.length > 0 ? (
              <span className="shrink-0 text-[10px] font-medium text-text-dim">
                {t.common.expandDetails}
              </span>
            ) : null}
          </div>

          <div className="min-h-0 flex-1">
            <OrgChartView
              chart={chart}
              lang={lang}
              fill={expanded}
              interactive={expanded}
              labels={{
                departmentManager: t.dashboard.orgDepartmentManager,
                supervisor: t.dashboard.orgSupervisor,
                lead: t.dashboard.orgLead,
                personel: t.dashboard.orgPersonelRole,
              }}
            />
          </div>
        </section>
      ) : (
        <div className="min-h-0" />
      )}

      {showRightColumn ? (
        <div className="flex h-full min-h-0 flex-col gap-3">
          {stats.length ? (
            <div className="grid shrink-0 grid-cols-2 gap-2">
              {stats.map((stat) => (
                <StatPill key={stat.label} stat={stat} />
              ))}
            </div>
          ) : null}

          {departments.length ? (
            <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3">
              <div className="shrink-0">
                <h4 className="text-xs font-semibold text-text">
                  {t.dashboard.monthlyDepartmentPerformance}
                </h4>
                <p className="mt-0.5 text-[10px] text-text-muted">
                  {t.dashboard.monthlyDepartmentPerformanceDesc}
                </p>
              </div>

              {totalScored === 0 ? (
                <div className="flex min-h-[110px] flex-1 items-center justify-center text-center text-xs text-text-muted">
                  {t.common.noData}
                </div>
              ) : (
                <>
                  <div className="mt-3 flex min-h-0 flex-1 flex-col justify-evenly gap-3">
                    {departments.map((item, index) => (
                      <DepartmentRateBar
                        key={item.department}
                        item={item}
                        index={index}
                        lang={lang}
                      />
                    ))}
                  </div>

                  {expanded ? (
                    <div className="mt-3 grid shrink-0 grid-cols-4 gap-1.5 border-t border-border-subtle pt-2.5 text-center">
                      <div className="rounded-md bg-sky-500/10 px-1.5 py-1">
                        <p className="text-[9px] font-medium text-sky-500">
                          {lang === "cn" ? "年假" : "AL"}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-text">{totals.al}</p>
                      </div>
                      <div className="rounded-md bg-violet-500/10 px-1.5 py-1">
                        <p className="text-[9px] font-medium text-violet-500">
                          {lang === "cn" ? "病假" : "MC"}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-text">{totals.mc}</p>
                      </div>
                      <div className="rounded-md bg-amber-500/10 px-1.5 py-1">
                        <p className="text-[9px] font-medium text-amber-500">
                          {lang === "cn" ? "外出" : "UPL"}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-text">{totals.upl}</p>
                      </div>
                      <div className="rounded-md bg-rose-500/10 px-1.5 py-1">
                        <p className="text-[9px] font-medium text-rose-500">
                          {lang === "cn" ? "缺勤" : "Absent"}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-text">
                          {totals.absent}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
