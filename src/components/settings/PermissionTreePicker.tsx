"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { NavIcon, type NavIconId } from "@/components/layout/NavIcons";
import { isGuestPermissionAllowed } from "@/lib/auth/guestPolicy";
import {
  collectPermissionIds,
  groupPermissions,
  permissionAccessKind,
  permissionAction,
  type PermissionAccessKind,
  type PermissionRow,
  type PermissionTreeLabel,
  type PermissionTreeNode,
} from "@/lib/auth/permissionTree";
import { fillTemplate, useLang, type Dict } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

type Props = {
  permissions: PermissionRow[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  /** When true, only .view / .read permissions can be selected (Guest role). */
  guestMode?: boolean;
};

const MODULE_ICON_IDS = new Set<string>([
  "dashboard",
  "itsm",
  "daily-operation",
  "safety",
  "sparepart",
  "training",
  "report",
  "organization",
  "user-management",
  "logs-center",
]);

function resolveLabel(t: Dict, lang: Lang, label: PermissionTreeLabel): string {
  if (label.source === "nav") return t.nav[label.key];
  if (label.source === "text") return lang === "cn" ? label.cn : label.en;
  return t.settings[label.key];
}

function actionLabel(t: Dict, code: string): string {
  const byCode = t.settings.permissionCodeLabels as Record<string, string>;
  const byAction = t.settings.permissionActions as Record<string, string>;
  const action = permissionAction(code);
  return byCode[code] ?? byAction[action] ?? action;
}

function selectionState(ids: number[], selected: Set<number>): "all" | "some" | "none" {
  if (ids.length === 0) return "none";
  let count = 0;
  for (const id of ids) {
    if (selected.has(id)) count += 1;
  }
  if (count === 0) return "none";
  if (count === ids.length) return "all";
  return "some";
}

function GroupCheckbox({
  state,
  onToggle,
  disabled,
}: {
  state: "all" | "some" | "none";
  onToggle: () => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = state === "some";
    }
  }, [state]);

  return (
    <input
      ref={ref}
      type="checkbox"
      className="size-3.5 shrink-0 rounded border-border accent-accent disabled:cursor-not-allowed disabled:opacity-40"
      checked={state === "all"}
      disabled={disabled}
      onChange={onToggle}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

const BADGE_CLS: Record<PermissionAccessKind, string> = {
  read: "border-sky-300 bg-sky-50 text-sky-700 [[data-theme=dark]_&]:border-sky-500/35 [[data-theme=dark]_&]:bg-sky-500/10 [[data-theme=dark]_&]:text-sky-300",
  write:
    "border-amber-300 bg-amber-50 text-amber-800 [[data-theme=dark]_&]:border-amber-500/35 [[data-theme=dark]_&]:bg-amber-500/10 [[data-theme=dark]_&]:text-amber-300",
};

function PermissionItemRow({
  permission,
  selected,
  guestMode,
  onToggle,
  t,
}: {
  permission: PermissionRow;
  selected: Set<number>;
  guestMode: boolean;
  onToggle: (id: number, next: boolean) => void;
  t: Dict;
}) {
  const allowed = !guestMode || isGuestPermissionAllowed(permission.code);
  const isOn = selected.has(permission.id);
  const kind = permissionAccessKind(permission.code);

  return (
    <label
      title={`${permission.description?.trim() || permission.code}\n${permission.code}`}
      className={[
        "flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs",
        allowed ? "cursor-pointer hover:bg-surface-hover" : "cursor-not-allowed opacity-45",
      ].join(" ")}
    >
      <span className="flex min-w-0 items-center gap-2">
        <input
          type="checkbox"
          className="size-3.5 shrink-0 rounded border-border accent-accent disabled:cursor-not-allowed"
          checked={isOn}
          disabled={!allowed}
          onChange={() => onToggle(permission.id, !isOn)}
        />
        <span className="truncate text-text">{actionLabel(t, permission.code)}</span>
      </span>
      <span
        className={[
          "shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none",
          BADGE_CLS[kind],
        ].join(" ")}
      >
        {kind === "read" ? t.settings.permissionRead : t.settings.permissionWrite}
      </span>
    </label>
  );
}

function SubmenuSection({
  node,
  selected,
  guestMode,
  permissionById,
  onToggleIds,
  resolve,
  t,
}: {
  node: PermissionTreeNode;
  selected: Set<number>;
  guestMode: boolean;
  permissionById: Map<number, PermissionRow>;
  onToggleIds: (ids: number[], select: boolean) => void;
  resolve: (label: PermissionTreeLabel) => string;
  t: Dict;
}) {
  const allIds = useMemo(() => collectPermissionIds(node), [node]);
  const toggleableIds = useMemo(() => {
    if (!guestMode) return allIds;
    return allIds.filter((id) => isGuestPermissionAllowed(permissionById.get(id)?.code ?? ""));
  }, [allIds, guestMode, permissionById]);

  const state = selectionState(toggleableIds, selected);
  const groupDisabled = guestMode && toggleableIds.length === 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <GroupCheckbox
          state={state}
          disabled={groupDisabled}
          onToggle={() => onToggleIds(toggleableIds, state !== "all")}
        />
        <span className="text-xs font-semibold text-text">{resolve(node.label)}</span>
        {state === "all" && toggleableIds.length > 0 ? (
          <span className="text-[11px] text-text-dim">{t.settings.permissionAllSelected}</span>
        ) : null}
      </div>

      {node.permissions.length > 0 || node.children.length > 0 ? (
        <div className="ml-1.5 space-y-1 border-l border-border-subtle pl-3.5">
          {node.permissions.map((p) => (
            <PermissionItemRow
              key={p.id}
              permission={p}
              selected={selected}
              guestMode={guestMode}
              onToggle={(id, next) => onToggleIds([id], next)}
              t={t}
            />
          ))}
          {node.children.map((child) => (
            <div key={child.id} className="pt-1">
              <SubmenuSection
                node={child}
                selected={selected}
                guestMode={guestMode}
                permissionById={permissionById}
                onToggleIds={onToggleIds}
                resolve={resolve}
                t={t}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ModuleCard({
  node,
  isOpen,
  selected,
  guestMode,
  permissionById,
  onToggleExpand,
  onToggleIds,
  resolve,
  t,
}: {
  node: PermissionTreeNode;
  isOpen: boolean;
  selected: Set<number>;
  guestMode: boolean;
  permissionById: Map<number, PermissionRow>;
  onToggleExpand: (id: string) => void;
  onToggleIds: (ids: number[], select: boolean) => void;
  resolve: (label: PermissionTreeLabel) => string;
  t: Dict;
}) {
  const allIds = useMemo(() => collectPermissionIds(node), [node]);
  const toggleableIds = useMemo(() => {
    if (!guestMode) return allIds;
    return allIds.filter((id) => isGuestPermissionAllowed(permissionById.get(id)?.code ?? ""));
  }, [allIds, guestMode, permissionById]);

  const selectedCount = useMemo(
    () => toggleableIds.filter((id) => selected.has(id)).length,
    [toggleableIds, selected]
  );
  const state = selectionState(toggleableIds, selected);
  const pct = toggleableIds.length > 0 ? Math.round((selectedCount / toggleableIds.length) * 100) : 0;
  const groupDisabled = guestMode && toggleableIds.length === 0;
  const hasIcon = MODULE_ICON_IDS.has(node.id);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => onToggleExpand(node.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleExpand(node.id);
          }
        }}
        className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-surface-hover/60"
      >
        <GroupCheckbox
          state={state}
          disabled={groupDisabled}
          onToggle={() => onToggleIds(toggleableIds, state !== "all")}
        />
        {hasIcon ? (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#132347] [[data-theme=dark]_&]:border [[data-theme=dark]_&]:border-border-subtle [[data-theme=dark]_&]:bg-bg/50">
            <NavIcon id={node.id as NavIconId} className="size-3.5" />
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-text">
          {resolve(node.label)}
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-border/60">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="w-9 text-right text-[11px] tabular-nums text-text-dim">
            {selectedCount}/{toggleableIds.length}
          </span>
          <span
            aria-hidden
            className={[
              "inline-flex size-4 items-center justify-center text-xs text-text-dim transition-transform",
              isOpen ? "rotate-180" : "",
            ].join(" ")}
          >
            ▾
          </span>
        </div>
      </div>

      {isOpen ? (
        <div className="space-y-3 border-t border-border-subtle bg-bg/20 px-4 py-3">
          {node.permissions.length > 0 ? (
            <div className="space-y-1">
              {node.permissions.map((p) => (
                <PermissionItemRow
                  key={p.id}
                  permission={p}
                  selected={selected}
                  guestMode={guestMode}
                  onToggle={(id, next) => onToggleIds([id], next)}
                  t={t}
                />
              ))}
            </div>
          ) : null}
          {node.children.map((child) => (
            <SubmenuSection
              key={child.id}
              node={child}
              selected={selected}
              guestMode={guestMode}
              permissionById={permissionById}
              onToggleIds={onToggleIds}
              resolve={resolve}
              t={t}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PermissionTreePicker({
  permissions,
  selectedIds,
  onChange,
  guestMode = false,
}: Props) {
  const { t, lang } = useLang();
  const tree = useMemo(() => groupPermissions(permissions), [permissions]);
  const permissionById = useMemo(
    () => new Map(permissions.map((p) => [p.id, p])),
    [permissions]
  );
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const totalCount = useMemo(() => {
    if (!guestMode) return permissions.length;
    return permissions.filter((p) => isGuestPermissionAllowed(p.code)).length;
  }, [permissions, guestMode]);

  const selectedCount = useMemo(() => {
    let count = 0;
    for (const id of selectedIds) {
      const row = permissionById.get(id);
      if (!row) continue;
      if (guestMode && !isGuestPermissionAllowed(row.code)) continue;
      count += 1;
    }
    return count;
  }, [selectedIds, permissionById, guestMode]);

  const resolve = (label: PermissionTreeLabel) => resolveLabel(t, lang, label);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleIds = (ids: number[], select: boolean) => {
    const set = new Set(selectedIds);
    for (const id of ids) {
      const row = permissionById.get(id);
      if (!row) continue;
      if (guestMode && !isGuestPermissionAllowed(row.code)) continue;
      if (select) set.add(id);
      else set.delete(id);
    }
    onChange([...set]);
  };

  const applyReadOnly = () => {
    const ids = permissions
      .filter((p) => {
        if (guestMode && !isGuestPermissionAllowed(p.code)) return false;
        return permissionAccessKind(p.code) === "read";
      })
      .map((p) => p.id);
    onChange(ids);
  };

  const clearAll = () => {
    onChange([]);
  };

  if (tree.length === 0) {
    return <p className="px-2 py-3 text-xs text-text-muted">{t.common.noData}</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            {t.settings.permissionsMatrix}
          </span>
          <span className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent">
            {fillTemplate(t.settings.permissionsSelectedCount, {
              selected: selectedCount,
              total: totalCount,
            })}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={applyReadOnly}
            className="cursor-pointer rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-100 [[data-theme=dark]_&]:border-sky-500/35 [[data-theme=dark]_&]:bg-sky-500/10 [[data-theme=dark]_&]:text-sky-300 [[data-theme=dark]_&]:hover:bg-sky-500/20"
          >
            {t.settings.permissionReadOnly}
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={selectedCount === 0}
            className="cursor-pointer rounded-md border border-danger/35 px-2.5 py-1 text-[11px] font-semibold text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.settings.permissionClearAll}
          </button>
        </div>
      </div>

      <div className="max-h-[min(32rem,55vh)] space-y-2 overflow-y-auto pr-0.5">
        {tree.map((node) => (
          <ModuleCard
            key={node.id}
            node={node}
            isOpen={expanded.has(node.id)}
            selected={selected}
            guestMode={guestMode}
            permissionById={permissionById}
            onToggleExpand={toggleExpand}
            onToggleIds={toggleIds}
            resolve={resolve}
            t={t}
          />
        ))}
      </div>
    </div>
  );
}
