"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, apiSend } from "@/lib/apiClient";
import { localizedName, useLang } from "@/lib/i18n";
import type { Division, Masters } from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SkeletonTable } from "@/components/ui/skeletons";
import { MasterTabs } from "./MasterTabs";

type PicRow = {
  id: number;
  systemUserId: number;
  employeeNo: string | null;
  nameEn: string | null;
  nameCn: string | null;
  divisionId: number | null;
  isPic: boolean;
};

type PicFilter = "all" | "on" | "off";

const inputCls =
  "rounded-md border border-border bg-bg/40 px-3 py-2 text-sm text-text outline-none focus:border-accent";
const th =
  "overflow-hidden text-ellipsis whitespace-nowrap px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim";
const td = "overflow-hidden text-ellipsis whitespace-nowrap px-3 py-2 text-xs text-text-muted";

type PicManagerProps = {
  /** Show Daily Operation master tabs (hide under User Management). */
  showTabs?: boolean;
};

export function PicManager({ showTabs = true }: PicManagerProps = {}) {
  const { lang, t } = useLang();
  const [rows, setRows] = useState<PicRow[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PicFilter>("all");
  const [pending, setPending] = useState<PicRow | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, masters] = await Promise.all([
        apiGet<{ rows: PicRow[]; candidates: PicRow[] }>("/users"),
        apiGet<Masters>("/masters"),
      ]);
      setRows([
        ...list.rows.map((row) => ({ ...row, isPic: true })),
        ...list.candidates.map((row) => ({ ...row, isPic: false })),
      ]);
      setDivisions(masters.divisions);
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

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (filter === "on" && !row.isPic) return false;
        if (filter === "off" && row.isPic) return false;
        if (!needle) return true;
        return [row.employeeNo, row.nameEn, row.nameCn].some((value) =>
          (value ?? "").toLowerCase().includes(needle),
        );
      })
      .sort((left, right) => (left.employeeNo ?? "").localeCompare(right.employeeNo ?? ""));
  }, [rows, search, filter]);

  const displayName = (row: PicRow) =>
    lang === "cn" ? row.nameCn || row.nameEn || "-" : row.nameEn || row.nameCn || "-";

  const confirmChange = async () => {
    if (!pending) return;
    setSaving(true);
    setError(null);
    try {
      if (pending.isPic) {
        await apiSend(`/users/${pending.id}`, "DELETE");
      } else {
        await apiSend("/users", "POST", { user_id: pending.id });
      }
      setPending(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.error);
      setPending(null);
    } finally {
      setSaving(false);
    }
  };

  const filters: { id: PicFilter; label: string }[] = [
    { id: "all", label: t.dailyOp.picFilterAll },
    { id: "on", label: t.dailyOp.picOn },
    { id: "off", label: t.dailyOp.picOff },
  ];

  return (
    <div>
      {showTabs ? <MasterTabs /> : null}

      <div className="mb-4">
        <h1 className="text-lg font-semibold text-text">{t.dailyOp.picTitle}</h1>
        <p className="text-sm text-text-muted">{t.dailyOp.picDesc}</p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          className={`${inputCls} w-64`}
          placeholder={t.dailyOp.picSearch}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={[
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                filter === item.id
                  ? "bg-accent-soft text-text"
                  : "border border-border text-text-muted hover:bg-surface-hover hover:text-text",
              ].join(" ")}
            >
              {item.label}
            </button>
          ))}
        </div>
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
          <table className="w-full min-w-[720px] table-fixed border-collapse">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[28%]" />
              <col className="w-[24%]" />
              <col className="w-[15%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead className="border-b border-border-subtle bg-bg/40">
              <tr>
                <th className={th}>{t.settings.employeeNo}</th>
                <th className={th}>{t.settings.accountName}</th>
                <th className={th}>{t.fields.division}</th>
                <th className={th}>{t.dailyOp.picStatus}</th>
                <th className={th}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td className={`${td} py-8 text-center`} colSpan={5}>
                    {t.dailyOp.picEmpty}
                  </td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-border-subtle/60 last:border-0 hover:bg-surface-hover/50"
                  >
                    <td className={`${td} text-text`} title={row.employeeNo ?? undefined}>
                      {row.employeeNo ?? "-"}
                    </td>
                    <td className={td} title={displayName(row)}>
                      {displayName(row)}
                    </td>
                    <td
                      className={td}
                      title={
                        row.divisionId == null
                          ? undefined
                          : localizedName(
                              divisions.find((division) => division.id === row.divisionId),
                              lang,
                            )
                      }
                    >
                      {row.divisionId == null
                        ? "-"
                        : localizedName(
                            divisions.find((division) => division.id === row.divisionId),
                            lang,
                          )}
                    </td>
                    <td className={td}>
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-[11px]",
                          row.isPic
                            ? "bg-accent-soft text-text"
                            : "border border-border text-text-dim",
                        ].join(" ")}
                      >
                        {row.isPic ? t.dailyOp.picOn : t.dailyOp.picOff}
                      </span>
                    </td>
                    <td className={td}>
                      <button
                        type="button"
                        onClick={() => setPending(row)}
                        className={
                          row.isPic
                            ? "rounded border border-danger/40 px-2 py-1 text-[11px] text-danger hover:bg-danger/10"
                            : "rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover hover:text-text"
                        }
                      >
                        {row.isPic ? t.dailyOp.unassign : t.dailyOp.assignPic}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {pending ? (
        <ConfirmDialog
          title={pending.isPic ? t.dailyOp.unassign : t.dailyOp.assignPic}
          confirmLabel={pending.isPic ? t.dailyOp.unassign : t.dailyOp.assignPic}
          confirmTone={pending.isPic ? "danger" : "accent"}
          message={
            pending.isPic
              ? t.dailyOp.unassignPicConfirm
              : t.dailyOp.assignPicConfirm.replace("{name}", displayName(pending))
          }
          busy={saving}
          onCancel={() => setPending(null)}
          onConfirm={() => void confirmChange()}
        />
      ) : null}
    </div>
  );
}
