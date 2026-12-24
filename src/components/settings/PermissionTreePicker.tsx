"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { useLang, type Dict } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

type Props = {
  permissions: PermissionRow[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  /** When true, only .view / .read permissions can be selected (Guest role). */
  guestMode?: boolean;
};

function resolveLabel(t: Dict, lang: Lang, label: PermissionTreeLabel): string {
  if (label.source === "nav") return t.nav[label.key];
  if (label.source === "text") return lang === "cn" ? label.cn : label.en;
  return t.settings[label.key];
}

function chipLabel(t: Dict, code: string): string {
  const byCode = t.settings.permissionCodeLabels as Record<string, string>;
  const byAction = t.settings.permissionActions as Record<string, string>;
  const action = permissionAction(code);
  return byCode[code] ?? byAction[action] ?? action;
}

const CHIP_SELECTED: Record<PermissionAccessKind, string> = {
  read: "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  write: "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300",
};

function PermissionChips({
  permissions,
  selected,
  guestMode,
  onToggleIds,
}: {
  permissions: PermissionRow[];
  selected: Set<number>;
  guestMode: boolean;
  onToggleIds: (ids: number[], select: boolean) => void;
}) {
  const { t } = useLang();
  const groups: { kind: PermissionAccessKind; label: string; rows: PermissionRow[] }[] = [
    { kind: "read", label: t.settings.permissionRead, rows: [] },
    { kind: "write", label: t.settings.permissionWrite, rows: [] },
  ];
  for (const p of permissions) {
    groups[permissionAccessKind(p.code) === "read" ? 0 : 1].rows.push(p);
  }

  return (
    <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
      {groups
        .filter((group) => group.rows.length > 0)
        .map((group) => (
          <span key={group.kind} className="flex flex-wrap items-center gap-1">
            <span className="text-[9px] font-bold uppercase tracking-wide text-text-dim">
              {group.label}
            </span>
            {group.rows.map((p) => {
              const allowed = !guestMode || isGuestPermissionAllowed(p.code);
              const isOn = selected.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={isOn}
                  disabled={!allowed}
                  title={`${p.description?.trim() || p.code}\n${p.code}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleIds([p.id], !isOn);
                  }}
                  className={[
                    "rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none transition-colors",
                    isOn
                      ? CHIP_SELECTED[group.kind]
                      : "border-border text-text-dim hover:border-text-dim hover:text-text",
                    "disabled:cursor-not-allowed disabled:opacity-40",
                  ].join(" ")}
                >
                  {chipLabel(t, p.code)}
                </button>
              );
            })}
          </span>
        ))}
    </span>
  );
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

function Chevron({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden
      className={[
        "inline-flex size-4 shrink-0 items-center justify-center text-text-dim transition-transform",
        open ? "rotate-90" : "",
      ].join(" ")}
    >
      ▸
    </span>
  );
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
      className="mt-0.5 disabled:cursor-not-allowed disabled:opacity-40"
      checked={state === "all"}
      disabled={disabled}
      onChange={onToggle}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

function TreeNodeRow({
  node,
  depth,
  expanded,
  selected,
  onToggleExpand,
  onToggleIds,
  resolve,
  guestMode,
  permissionById,
}: {
  node: PermissionTreeNode;
  depth: number;
  expanded: Set<string>;
  selected: Set<number>;
  onToggleExpand: (id: string) => void;
  onToggleIds: (ids: number[], select: boolean) => void;
  resolve: (label: PermissionTreeLabel) => string;
  guestMode: boolean;
  permissionById: Map<number, PermissionRow>;
}) {
  const allIds = useMemo(() => collectPermissionIds(node), [node]);
  const toggleableIds = useMemo(() => {
    if (!guestMode) return allIds;
    return allIds.filter((id) => {
      const code = permissionById.get(id)?.code ?? "";
      return isGuestPermissionAllowed(code);
    });
  }, [allIds, guestMode, permissionById]);

  const state = selectionState(toggleableIds, selected);
  const isOpen = expanded.has(node.id);
  const hasChildren = node.children.length > 0;
  const pad = 8 + depth * 12;
  const groupDisabled = guestMode && toggleableIds.length === 0;

  return (
    <div>
      <div
        className={[
          "flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-surface-hover",
          hasChildren ? "cursor-pointer" : "",
        ].join(" ")}
        style={{ paddingLeft: pad }}
        onClick={() => {
          if (hasChildren) onToggleExpand(node.id);
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="shrink-0 cursor-pointer text-text-dim"
            aria-expanded={isOpen}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(node.id);
            }}
          >
            <Chevron open={isOpen} />
          </button>
        ) : (
          <span className="inline-block size-4 shrink-0" />
        )}
        <GroupCheckbox
          state={state}
          disabled={groupDisabled}
          onToggle={() => onToggleIds(toggleableIds, state !== "all")}
        />
        <span
          className={[
            "min-w-0 flex-1 truncate text-text",
            hasChildren ? "font-semibold" : "font-medium",
          ].join(" ")}
        >
          {resolve(node.label)}
        </span>
        {node.permissions.length > 0 ? (
          <PermissionChips
            permissions={node.permissions}
            selected={selected}
            guestMode={guestMode}
            onToggleIds={onToggleIds}
          />
        ) : null}
        {hasChildren ? (
          <span className="shrink-0 text-[10px] text-text-dim">
            {toggleableIds.filter((id) => selected.has(id)).length}/{toggleableIds.length}
          </span>
        ) : null}
      </div>

      {hasChildren && isOpen ? (
        <div>
          {node.children.map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              selected={selected}
              onToggleExpand={onToggleExpand}
              onToggleIds={onToggleIds}
              resolve={resolve}
              guestMode={guestMode}
              permissionById={permissionById}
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

  if (tree.length === 0) {
    return <p className="px-2 py-3 text-xs text-text-muted">{t.common.noData}</p>;
  }

  return (
    <div className="min-h-80 max-h-[min(36rem,60vh)] space-y-0.5 overflow-y-auto rounded-md border border-border bg-bg/30 p-2">
      {tree.map((node) => (
        <TreeNodeRow
          key={node.id}
          node={node}
          depth={0}
          expanded={expanded}
          selected={selected}
          onToggleExpand={toggleExpand}
          onToggleIds={toggleIds}
          resolve={resolve}
          guestMode={guestMode}
          permissionById={permissionById}
        />
      ))}
    </div>
  );
}
