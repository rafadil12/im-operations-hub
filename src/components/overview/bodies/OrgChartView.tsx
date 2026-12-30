"use client";

import { useMemo } from "react";
import type { ModuleCardData } from "@/data/overview";
import { useLang } from "@/lib/i18n";
import { divisionColor } from "@/lib/training/copy";

type OrgChartSource = NonNullable<ModuleCardData["orgChart"]>;

export type FlatOrgNode = {
  id: string;
  parentId: string | null;
  name: string;
  role: string;
  kind: "company" | "division" | "person";
  accent: string;
  isLead?: boolean;
  isTopLevel?: boolean;
  leadBadge?: string;
  _expanded?: boolean;
};

export type OrgTreeNode = FlatOrgNode & {
  children: OrgTreeNode[];
};

type OrgChartLabels = {
  departmentManager?: string;
  supervisor?: string;
  lead?: string;
  personel?: string;
};

function orgDivisionAccent(name: string): string {
  if (/logistics|物流/i.test(name)) return divisionColor("Intelligent Logistics");
  if (/^IT$|信息技术/i.test(name)) return divisionColor("IT");
  if (/^MES$/i.test(name)) return divisionColor("MES");
  return divisionColor(name);
}

function personInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && /[A-Za-z]/.test(words[0]) && /[A-Za-z]/.test(words[1])) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const latin = trimmed.match(/[A-Za-z]/);
  if (latin) return latin[0].toUpperCase();
  return trimmed.slice(0, 1).toUpperCase();
}

/** Convert screaming ALL-CAPS Latin names to crisp Title Case; leave mixed-case and CJK untouched. */
function formatDisplayName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  const hasUpper = /[A-Z]/.test(trimmed);
  const hasLower = /[a-z]/.test(trimmed);
  if (hasUpper && !hasLower) {
    return trimmed
      .toLowerCase()
      .replace(/(^|[\s\-/.])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
  }
  return trimmed;
}

function nodeDisplayName(
  node: { nameEn: string; nameCn: string },
  lang: string,
): string {
  const full = lang === "cn" ? node.nameCn || node.nameEn : node.nameEn || node.nameCn;
  return full.trim();
}

function nodeDisplayRole(
  node: { roleEn: string; roleCn: string },
  lang: string,
): string {
  return (lang === "cn" ? node.roleCn || node.roleEn : node.roleEn || node.roleCn).trim();
}

function stripLeadSuffix(role: string): string {
  return role.replace(/\s*[·•]\s*(Lead|负责人)\s*$/i, "").trim();
}

function compactRoleForDivision(role: string, divisionName: string): string {
  const cleaned = stripLeadSuffix(role) || role;
  const div = divisionName.trim();
  if (!div) return cleaned;
  const escaped = div.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = cleaned
    .replace(new RegExp(`^${escaped}(?:\\s+|(?=[\\u4e00-\\u9fff]))`, "i"), "")
    .trim();
  return stripped || cleaned;
}

/** True when multiple top-level nodes require a synthetic company root inside the tree. */
export function hasSyntheticCompanyRoot(chart: OrgChartSource): boolean {
  const rootCount = (chart.nodes ?? []).filter((node) => node.parentId == null).length;
  return rootCount > 1;
}

/** Flatten overview orgChart into normalized hierarchy rows (id + parentId). */
export function mapOrgChartToFlatNodes(
  chart: OrgChartSource,
  labels: OrgChartLabels,
  lang: string,
): FlatOrgNode[] {
  const leadBadge = labels.lead || (lang === "cn" ? "负责人" : "Lead");

  const mapped = (chart.nodes ?? []).map((node) => {
    const isTopLevel = node.kind === "person" && !node.division;
    const accent =
      node.kind === "division"
        ? orgDivisionAccent(node.nameEn)
        : node.division
          ? orgDivisionAccent(node.division)
          : "#3b82f6";

    return {
      id: node.id,
      parentId: node.parentId,
      name:
        node.kind === "division"
          ? lang === "cn"
            ? node.nameCn || node.nameEn
            : node.nameEn
          : nodeDisplayName(node, lang),
      role: node.kind === "division" ? node.roleEn : nodeDisplayRole(node, lang),
      kind: node.kind as FlatOrgNode["kind"],
      accent,
      isLead: Boolean(node.isLead),
      isTopLevel,
      leadBadge: node.isLead ? leadBadge : undefined,
      _expanded: true,
    };
  });

  const rootIds = new Set(
    mapped.filter((node) => node.parentId == null).map((node) => node.id),
  );
  if (rootIds.size <= 1) return mapped;

  const companyId = "company-root";
  return [
    {
      id: companyId,
      parentId: null,
      name: chart.company,
      role: "",
      kind: "company",
      accent: "#64748b",
      _expanded: true,
    },
    ...mapped.map((node) =>
      node.parentId == null ? { ...node, parentId: companyId } : node,
    ),
  ];
}

/** Build a cycle-safe recursive tree from flat nodes. */
export function buildOrgTree(flatNodes: FlatOrgNode[]): OrgTreeNode[] {
  const byId = new Map<string, FlatOrgNode>();
  for (const node of flatNodes) {
    byId.set(node.id, node);
  }

  const childrenMap = new Map<string | null, FlatOrgNode[]>();
  for (const node of flatNodes) {
    const parentKey = node.parentId != null && byId.has(node.parentId) ? node.parentId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(node);
    childrenMap.set(parentKey, list);
  }

  const visited = new Set<string>();

  function attach(node: FlatOrgNode): OrgTreeNode {
    visited.add(node.id);
    const rawChildren = childrenMap.get(node.id) ?? [];
    const children: OrgTreeNode[] = [];
    for (const child of rawChildren) {
      if (visited.has(child.id)) continue;
      children.push(attach(child));
    }
    return { ...node, children };
  }

  const roots = childrenMap.get(null) ?? [];
  return roots.filter((root) => !visited.has(root.id)).map(attach);
}

function subtreeMetrics(node: OrgTreeNode): { count: number; maxNameLen: number } {
  let count = node.kind === "person" ? 1 : 0;
  let maxNameLen = node.kind === "person" ? node.name.trim().length : node.name.trim().length;
  for (const child of node.children) {
    const sub = subtreeMetrics(child);
    count += sub.count;
    if (sub.maxNameLen > maxNameLen) maxNameLen = sub.maxNameLen;
  }
  return { count, maxNameLen };
}

function branchColumnSpec(node: OrgTreeNode, compact: boolean): string {
  const { count, maxNameLen } = subtreeMetrics(node);
  const byCount = count >= 4 ? 0.3 : count >= 3 ? 0.15 : 0;
  const byName = maxNameLen >= 18 ? 0.15 : 0;
  const weight = Number((1 + byCount + byName).toFixed(2));
  const minPx =
    weight >= 1.35 ? (compact ? 208 : 252) : compact ? 156 : 196;
  return `minmax(${minPx}px, ${weight}fr)`;
}

const TREE_LINE_COLOR = "color-mix(in srgb, var(--accent) 26%, var(--border))";

function divisionLineColor(accent: string): string {
  return `color-mix(in srgb, ${accent} 38%, var(--border))`;
}

/** Floating executive node card (GM, Supervisor, or synthetic Company root). */
function ExecutiveNodeCard({
  node,
  compact,
  depth,
}: {
  node: OrgTreeNode;
  compact: boolean;
  depth: number;
}) {
  if (node.kind === "company") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-surface px-4 py-1.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
        <span className="size-2 rounded-full bg-accent" aria-hidden />
        <span className="text-[11px] font-semibold tracking-wide text-text">
          {node.name}
        </span>
      </div>
    );
  }

  const displayName = formatDisplayName(node.name);
  const initials = personInitials(displayName);
  const isRootExec = depth === 0;

  return (
    <div
      className={[
        "relative inline-flex items-center gap-2.5 rounded-xl border bg-surface shadow-[0_2px_10px_rgba(15,23,42,0.05)] transition-shadow hover:shadow-[0_4px_14px_rgba(15,23,42,0.08)]",
        compact ? "min-w-[205px] px-3 py-2" : "min-w-[240px] px-4 py-2.5",
      ].join(" ")}
      style={{
        borderColor: isRootExec
          ? "color-mix(in srgb, var(--accent) 34%, var(--border))"
          : "color-mix(in srgb, var(--border) 90%, transparent)",
      }}
      title={`${displayName}${node.role ? ` · ${node.role}` : ""}`}
    >
      <span
        className={[
          "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
          compact ? "size-7 text-[10.5px]" : "size-8 text-xs",
        ].join(" ")}
        style={{
          background: isRootExec
            ? "linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)"
            : "linear-gradient(135deg, #0ea5e9 0%, #3b82f6 100%)",
          boxShadow: isRootExec
            ? "0 0 0 3px color-mix(in srgb, #3b82f6 16%, transparent)"
            : "0 0 0 2.5px color-mix(in srgb, #0ea5e9 14%, transparent)",
        }}
        aria-hidden
      >
        {initials}
      </span>

      <div className="min-w-0 text-left">
        <p
          className={[
            "font-semibold leading-tight text-text",
            compact ? "text-[12px]" : "text-[13px]",
          ].join(" ")}
        >
          {displayName}
        </p>
        {node.role ? (
          <p className="mt-0.5 text-[10.5px] leading-tight text-text-muted">
            {node.role}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Refined division capsule header pill. */
function DivisionPill({
  division,
  compact,
}: {
  division: OrgTreeNode;
  compact: boolean;
}) {
  const memberCount = Number(division.role) || subtreeMetrics(division).count;

  return (
    <div
      className={[
        "inline-flex items-center gap-2 rounded-full border bg-surface shadow-[0_1px_4px_rgba(15,23,42,0.04)]",
        compact ? "px-2.5 py-1" : "px-3.5 py-1.5",
      ].join(" ")}
      style={{
        borderColor: `color-mix(in srgb, ${division.accent} 34%, var(--border))`,
        backgroundImage: `linear-gradient(180deg, color-mix(in srgb, ${division.accent} 7%, var(--surface)) 0%, var(--surface) 100%)`,
      }}
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{
          backgroundColor: division.accent,
          boxShadow: `0 0 0 2.5px color-mix(in srgb, ${division.accent} 22%, transparent)`,
        }}
        aria-hidden
      />
      <span
        className={[
          "whitespace-nowrap font-semibold leading-none text-text",
          compact ? "text-[11px]" : "text-xs",
        ].join(" ")}
      >
        {division.name}
      </span>
      <span
        className="inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold leading-none tabular-nums"
        style={{
          backgroundColor: `color-mix(in srgb, ${division.accent} 14%, transparent)`,
          color: division.accent,
        }}
      >
        {memberCount}
      </span>
    </div>
  );
}

/** Lead or direct-report member card inside a division branch. */
function DivisionMemberCard({
  node,
  divisionName,
  compact,
  isBranchRoot,
}: {
  node: OrgTreeNode;
  divisionName: string;
  compact: boolean;
  isBranchRoot: boolean;
}) {
  const displayName = formatDisplayName(node.name);
  const initials = personInitials(displayName);
  const fullRole = stripLeadSuffix(node.role) || node.role;
  const shortRole = compactRoleForDivision(node.role, divisionName);
  const isLead = Boolean(node.isLead);
  const prominent = isLead || isBranchRoot;

  return (
    <div
      className={[
        "relative flex min-w-0 items-center gap-2 overflow-hidden bg-surface transition-all",
        prominent
          ? [
              "rounded-xl border shadow-[0_2px_7px_rgba(15,23,42,0.045)] hover:shadow-[0_3px_10px_rgba(15,23,42,0.07)]",
              compact ? "px-2.5 py-2" : "px-3 py-2.5",
            ].join(" ")
          : [
              "rounded-lg border border-border/70 shadow-[0_1px_2px_rgba(15,23,42,0.025)] hover:border-border hover:shadow-[0_2px_6px_rgba(15,23,42,0.05)]",
              compact ? "px-2 py-1.5" : "px-2.5 py-2",
            ].join(" "),
      ].join(" ")}
      style={
        prominent
          ? {
              borderColor: `color-mix(in srgb, ${node.accent} 32%, var(--border))`,
            }
          : undefined
      }
      title={`${displayName} · ${fullRole}`}
    >
      {/* Subtle 2px top accent hairline on Lead cards */}
      {isLead ? (
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, ${node.accent}, color-mix(in srgb, ${node.accent} 35%, transparent))`,
          }}
          aria-hidden
        />
      ) : null}

      <span
        className={[
          "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
          prominent
            ? compact
              ? "size-6 text-[9.5px]"
              : "size-7 text-[10.5px]"
            : compact
              ? "size-[22px] text-[9px]"
              : "size-6 text-[10px]",
        ].join(" ")}
        style={
          isLead
            ? {
                backgroundColor: node.accent,
                color: "#ffffff",
                boxShadow: `0 0 0 2.5px color-mix(in srgb, ${node.accent} 18%, transparent)`,
              }
            : {
                backgroundColor: `color-mix(in srgb, ${node.accent} 14%, transparent)`,
                color: node.accent,
              }
        }
        aria-hidden
      >
        {initials}
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={[
            "leading-snug text-text",
            prominent ? "font-semibold" : "font-medium",
            compact ? "text-[11.5px]" : "text-[12.5px]",
          ].join(" ")}
        >
          {displayName}
        </p>

        <div className="mt-0.5 flex flex-wrap items-center gap-1">
          {isLead && node.leadBadge ? (
            <span
              className="inline-flex shrink-0 items-center rounded-full px-1.5 py-[1px] text-[8.5px] font-semibold leading-tight"
              style={{
                backgroundColor: `color-mix(in srgb, ${node.accent} 14%, transparent)`,
                color: node.accent,
              }}
            >
              {node.leadBadge}
            </span>
          ) : null}
          {shortRole ? (
            <span className="text-[10px] leading-tight text-text-muted">
              {shortRole}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Recursive curved branch list for a person's direct reports inside a division. */
function SubordinateBranch({
  node,
  divisionName,
  accent,
  compact,
  isBranchRoot = false,
}: {
  node: OrgTreeNode;
  divisionName: string;
  accent: string;
  compact: boolean;
  isBranchRoot?: boolean;
}) {
  const lineColor = divisionLineColor(accent);
  const children = [...node.children].sort(
    (a, b) => Number(Boolean(b.isLead)) - Number(Boolean(a.isLead)),
  );

  return (
    <div className="min-w-0">
      <DivisionMemberCard
        node={node}
        divisionName={divisionName}
        compact={compact}
        isBranchRoot={isBranchRoot}
      />

      {children.length > 0 ? (
        <div className="relative pl-6">
          {children.map((child, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === children.length - 1;
            const elbowHeight = isFirst
              ? compact
                ? 30
                : 33
              : compact
                ? 28
                : 31;

            return (
              <div
                key={child.id}
                className={isFirst ? "relative pt-2" : "relative pt-1.5"}
              >
                {!isLast ? (
                  <span
                    className="pointer-events-none absolute -left-[10px] bottom-0 top-0 w-[1.5px]"
                    style={{ backgroundColor: lineColor }}
                    aria-hidden
                  />
                ) : null}

                {/* Curved L-elbow in the left gutter connecting trunk to child card */}
                <span
                  className="pointer-events-none absolute -left-[10px] top-0 w-[10px] rounded-bl-[10px] border-b-[1.5px] border-l-[1.5px]"
                  style={{ height: `${elbowHeight}px`, borderColor: lineColor }}
                  aria-hidden
                />

                <SubordinateBranch
                  node={child}
                  divisionName={divisionName}
                  accent={accent}
                  compact={compact}
                />
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** One division column under the top-down org tree bracket. */
function DivisionColumnBranch({
  division,
  compact,
}: {
  division: OrgTreeNode;
  compact: boolean;
}) {
  const lineColor = divisionLineColor(division.accent);
  const topMembers = [...division.children].sort(
    (a, b) => Number(Boolean(b.isLead)) - Number(Boolean(a.isLead)),
  );

  return (
    <div className="flex min-w-0 flex-col items-center px-1.5">
      <DivisionPill division={division} compact={compact} />

      {topMembers.length > 0 ? (
        <>
          <div className="flex flex-col items-center" aria-hidden>
            <span
              className="h-3 w-[1.5px]"
              style={{ backgroundColor: lineColor }}
            />
          </div>

          <div className="w-full space-y-2">
            {topMembers.map((member) => (
              <SubordinateBranch
                key={member.id}
                node={member}
                divisionName={division.name}
                accent={division.accent}
                compact={compact}
                isBranchRoot
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Recursive top-down tree for executive layers down to division branches. */
function ExecutiveTreeBranch({
  node,
  compact,
  depth = 0,
}: {
  node: OrgTreeNode;
  compact: boolean;
  depth?: number;
}) {
  if (node.kind === "division") {
    return <DivisionColumnBranch division={node} compact={compact} />;
  }

  const children = node.children;
  const gridTemplateColumns =
    children.length > 1
      ? children.map((child) => branchColumnSpec(child, compact)).join(" ")
      : undefined;

  return (
    <div className="flex w-full flex-col items-center">
      <ExecutiveNodeCard node={node} compact={compact} depth={depth} />

      {children.length === 1 ? (
        <>
          <div className="relative flex flex-col items-center" aria-hidden>
            <span
              className={compact ? "h-3.5 w-[1.5px]" : "h-4 w-[1.5px]"}
              style={{ backgroundColor: TREE_LINE_COLOR }}
            />
            <span
              className="z-[2] -mb-[2.5px] -mt-[2.5px] size-[5px] rounded-full"
              style={{
                backgroundColor: TREE_LINE_COLOR,
                boxShadow: "0 0 0 2px var(--surface)",
              }}
            />
          </div>
          <ExecutiveTreeBranch
            node={children[0]}
            compact={compact}
            depth={depth + 1}
          />
        </>
      ) : null}

      {children.length > 1 ? (
        <div className="flex w-full flex-col items-center">
          {/* Stem dropping from parent to horizontal bridge */}
          <span
            className={compact ? "h-3 w-[1.5px]" : "h-4 w-[1.5px]"}
            style={{ backgroundColor: TREE_LINE_COLOR }}
            aria-hidden
          />

          {/* Multi-branch horizontal bracket + child columns (zero gap so bridge is unbroken) */}
          <div
            className="grid w-full items-start"
            style={{ gridTemplateColumns }}
          >
            {children.map((child, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === children.length - 1;
              const childDotColor =
                child.kind === "division" ? child.accent : TREE_LINE_COLOR;

              return (
                <div key={child.id} className="flex min-w-0 flex-col items-center">
                  {/* Smooth curved connector bracket segment */}
                  <div className="relative h-5 w-full" aria-hidden>
                    {isFirst ? (
                      <span
                        className="absolute bottom-0 right-0 top-0 rounded-tl-xl border-l-[1.5px] border-t-[1.5px]"
                        style={{
                          left: "calc(50% - 0.75px)",
                          borderColor: TREE_LINE_COLOR,
                        }}
                      />
                    ) : isLast ? (
                      <span
                        className="absolute bottom-0 left-0 top-0 rounded-tr-xl border-r-[1.5px] border-t-[1.5px]"
                        style={{
                          right: "calc(50% - 0.75px)",
                          borderColor: TREE_LINE_COLOR,
                        }}
                      />
                    ) : (
                      <>
                        <span
                          className="absolute inset-x-0 top-0 h-[1.5px]"
                          style={{ backgroundColor: TREE_LINE_COLOR }}
                        />
                        <span
                          className="absolute bottom-0 left-1/2 top-0 w-[1.5px] -translate-x-1/2"
                          style={{ backgroundColor: TREE_LINE_COLOR }}
                        />
                      </>
                    )}

                    {/* Subtle junction dot entering child pill/node */}
                    <span
                      className="absolute -bottom-[2.5px] left-1/2 z-[2] size-[5px] -translate-x-1/2 rounded-full"
                      style={{
                        backgroundColor: childDotColor,
                        boxShadow: "0 0 0 2px var(--surface)",
                      }}
                    />
                  </div>

                  <div className="w-full">
                    <ExecutiveTreeBranch
                      node={child}
                      compact={compact}
                      depth={depth + 1}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

type OrgChartViewProps = {
  chart: OrgChartSource;
  labels: OrgChartLabels;
  lang: string;
  /** When true, fill parent height (expand modal) with roomier spacing. */
  fill?: boolean;
  /** Preserved for caller compatibility; layout is natively readable and scrollable. */
  interactive?: boolean;
};

export function OrgChartView({
  chart,
  labels,
  lang,
  fill = false,
}: OrgChartViewProps) {
  const { t } = useLang();

  const roots = useMemo(() => {
    const flat = mapOrgChartToFlatNodes(chart, labels, lang);
    return buildOrgTree(flat);
  }, [chart, labels, lang]);

  if (roots.length === 0) {
    return (
      <div
        className={[
          "flex h-full w-full items-center justify-center text-sm text-text-muted",
          fill ? "min-h-0" : "min-h-[20rem]",
        ].join(" ")}
      >
        {t.common.noData}
      </div>
    );
  }

  const compact = !fill;

  return (
    <div
      className={[
        "w-full overflow-auto rounded-xl border border-border-subtle/80",
        fill ? "h-full min-h-0 p-5" : "max-h-[29rem] px-2.5 py-3.5",
      ].join(" ")}
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg) 55%, var(--surface))",
        backgroundImage:
          "radial-gradient(color-mix(in srgb, var(--border) 72%, transparent) 1px, transparent 1px)",
        backgroundSize: "16px 16px",
      }}
    >
      <div className={fill ? "mx-auto max-w-5xl" : "mx-auto w-full"}>
        {roots.map((root) => (
          <ExecutiveTreeBranch key={root.id} node={root} compact={compact} />
        ))}
      </div>
    </div>
  );
}
