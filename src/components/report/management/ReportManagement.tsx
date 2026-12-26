"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { apiGetAbs, getApiErrorMessage } from "@/lib/apiClient";
import { localizedField, localizedName, useLang } from "@/lib/i18n";
import {
  areaColor,
  buildAreaWeekReportRows,
  getWeekNumberForDate,
  groupLinesByWeek,
  mergeSelectableWeekNumbers,
  reportText,
  type AreaWeekReportRow,
  type ReportArea,
  type ReportSubItem,
  type ReportLanguage,
  type ReportLine,
  type ReportWeek,
  type ReportWeekAttachment,
} from "@/lib/report";
import { SkeletonTable } from "@/components/ui/skeletons";
import { buildAttachmentMap } from "@/lib/report/attachmentLookup";
import { ReportAttachmentsModal } from "./ReportAttachmentsModal";
import { ReportWeekFormModal } from "./ReportWeekFormModal";
import { SummaryFilterPanel } from "./SummaryFilterPanel";
import { SummaryFullViewWorkspace } from "./SummaryFullViewWorkspace";
import { SummaryTable } from "./SummaryTable";
import { useSummaryTableControls } from "./useSummaryTableControls";
import { WeekReportList } from "./WeekReportList";

const filterCtrl =
  "rounded-md border border-border bg-bg/40 px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent";

type ActiveTab = number | "summary" | null;

export type ReportManagementMode = "summary" | "reports";

type ReportFilterBarProps = {
  language: ReportLanguage;
  year: number;
  onYearChange: (year: number) => void;
  filterWeek: number | "all";
  onFilterWeekChange: (value: number | "all") => void;
  weekOptions: number[];
  onToday: () => void;
};

function FilterField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-text-dim">
        {label}
      </label>
      {children}
    </div>
  );
}

function ReportFilterBar({
  language,
  year,
  onYearChange,
  filterWeek,
  onFilterWeekChange,
  weekOptions,
  onToday,
}: ReportFilterBarProps) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border-subtle bg-surface p-3">
      <FilterField label={reportText("year", language)} className="w-[calc(50%-0.375rem)] min-w-0 sm:w-auto sm:min-w-[88px]">
        <select
          className={filterCtrl + " w-full sm:min-w-[88px]"}
          value={year}
          onChange={(e) => onYearChange(Number(e.target.value))}
          aria-label={reportText("year", language)}
        >
          {[2025, 2026, 2027].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </FilterField>
      <FilterField label={reportText("week", language)} className="w-[calc(50%-0.375rem)] min-w-0 sm:w-auto sm:min-w-[140px]">
        <select
          className={filterCtrl + " w-full sm:min-w-[140px]"}
          value={filterWeek === "all" ? "all" : String(filterWeek)}
          onChange={(e) =>
            onFilterWeekChange(e.target.value === "all" ? "all" : Number(e.target.value))
          }
        >
          <option value="all">{reportText("allWeeks", language)}</option>
          {weekOptions.map((w) => (
            <option key={w} value={w}>
              Week {w}
            </option>
          ))}
        </select>
      </FilterField>
      <button
        type="button"
        onClick={onToday}
        className="cursor-pointer rounded-md border border-border bg-bg/40 px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover"
      >
        {reportText("today", language)}
      </button>
      <p className="min-w-0 flex-1 basis-full rounded-md border border-accent/20 bg-accent/5 px-3 py-1 text-xs leading-relaxed text-text-muted sm:basis-0">
        {reportText("oneReportRule", language)}
      </p>
    </div>
  );
}

export function ReportManagement({ mode }: { mode: ReportManagementMode }) {
  const { lang } = useLang();
  const language = lang as ReportLanguage;
  const access = useRoleAccess();
  const { success: toastSuccess, error: toastError } = useToast();

  const [year, setYear] = useState(new Date().getFullYear());
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    mode === "summary" ? "summary" : null
  );
  const linesRequestRef = useRef(0);
  const [filterWeek, setFilterWeek] = useState<number | "all">("all");
  const [filterArea, setFilterArea] = useState<number | "all">("all");
  const [filterSubItem, setFilterSubItem] = useState<number | "all">("all");
  const [search, setSearch] = useState("");
  const [weeks, setWeeks] = useState<ReportWeek[]>([]);
  const [areas, setAreas] = useState<ReportArea[]>([]);
  const [subItems, setSubItems] = useState<ReportSubItem[]>([]);
  const [lines, setLines] = useState<ReportLine[]>([]);
  const [attachments, setAttachments] = useState<ReportWeekAttachment[]>([]);
  const [attachmentsModalOpen, setAttachmentsModalOpen] = useState(false);
  const [attachmentsModalItems, setAttachmentsModalItems] = useState<ReportWeekAttachment[]>([]);
  const [attachmentsModalTitle, setAttachmentsModalTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weekFormOpen, setWeekFormOpen] = useState(false);
  const [weekFormMode, setWeekFormMode] = useState<"create" | "edit" | "view">("create");
  const [weekFormWeek, setWeekFormWeek] = useState(getWeekNumberForDate());
  const [submitting, setSubmitting] = useState(false);
  const [reopenWeekNumber, setReopenWeekNumber] = useState<number | null>(null);
  const [deleteWeekRow, setDeleteWeekRow] = useState<AreaWeekReportRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [summaryFullscreenOpen, setSummaryFullscreenOpen] = useState(false);

  const isSummary = mode === "summary";
  const areaId =
    isSummary || typeof activeTab !== "number" || activeTab <= 0 ? null : activeTab;
  const canCreate = access.canCreateReportLine;
  const canUpdate = access.canUpdateReportLine;
  const canDelete = access.canDeleteReportLine;
  const canSubmit = access.canSubmitReport;
  const canReopen = access.canReopenReport;

  const loadWeeks = useCallback(async () => {
    const res = await apiGetAbs<{ success: boolean; data: ReportWeek[] }>(
      `/api/report/weeks?year=${year}`
    );
    if (res.success && res.data) setWeeks(res.data);
  }, [year]);

  const areaReady =
    isSummary || (areaId != null && areas.some((area) => area.id === areaId));

  const loadLines = useCallback(
    async (signal?: AbortSignal) => {
      const requestId = ++linesRequestRef.current;

      if (!areaReady) {
        setLines([]);
        setAttachments([]);
        setLoading(true);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ year: String(year) });
        if (!isSummary && areaId != null) qs.set("areaId", String(areaId));

        const res = await apiGetAbs<{
          success: boolean;
          data: ReportLine[];
          areas?: ReportArea[];
          subItems?: ReportSubItem[];
          attachments?: ReportWeekAttachment[];
          error?: string;
        }>(`/api/report/lines?${qs}`, { signal });

        if (requestId !== linesRequestRef.current || signal?.aborted) return;
        if (!res.success) throw new Error(res.error ?? "Failed");
        setLines(res.data ?? []);
        setAttachments(res.attachments ?? []);
        if (res.subItems) setSubItems(res.subItems);
      } catch (err) {
        if (requestId !== linesRequestRef.current || signal?.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(getApiErrorMessage(err) || reportText("errorLoad", language));
        setLines([]);
        setAttachments([]);
      } finally {
        if (requestId === linesRequestRef.current && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [year, areaId, isSummary, language, areaReady]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load weeks when the loader identity changes
    void loadWeeks();
  }, [loadWeeks]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await apiGetAbs<{ success: boolean; data: ReportArea[]; error?: string }>(
          "/api/report/areas",
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        if (!res.success) throw new Error(res.error ?? "Failed");
        setAreas(res.data ?? []);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(getApiErrorMessage(err) || reportText("errorLoad", language));
        setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [language]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load lines when the loader identity changes
    void loadLines(controller.signal);
    return () => controller.abort();
  }, [loadLines]);

  useEffect(() => {
    if (mode === "summary" || !areas.length) return;
    if (typeof activeTab === "number" && areas.some((area) => area.id === activeTab)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- default the reports tab to the first area
    setActiveTab(areas[0].id);
  }, [areas, activeTab, mode]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset filters when the report mode changes
    setFilterWeek("all");
    setFilterArea("all");
    setFilterSubItem("all");
    setSearch("");
    setWeekFormOpen(false);
    setReopenWeekNumber(null);
    setDeleteWeekRow(null);
  }, [activeTab, year]);

  const weekOptions = useMemo(
    () => mergeSelectableWeekNumbers(year, weeks.map((w) => w.weekNumber)),
    [year, weeks]
  );

  const areaById = useMemo(() => new Map(areas.map((area) => [area.id, area])), [areas]);

  const visibleAttachments = useMemo(() => {
    if (isSummary || areaId == null) return attachments;
    return attachments.filter((item) => item.areaId === areaId);
  }, [attachments, areaId, isSummary]);

  const attachmentMap = useMemo(() => buildAttachmentMap(visibleAttachments), [visibleAttachments]);

  const openAttachmentsModal = useCallback(
    (items: ReportWeekAttachment[], title: string) => {
      setAttachmentsModalItems(items);
      setAttachmentsModalTitle(title);
      setAttachmentsModalOpen(true);
    },
    []
  );

  const filteredLines = useMemo(() => {
    const q = isSummary ? search.trim().toLowerCase() : "";
    return lines.filter((row) => {
      if (filterArea !== "all" && row.areaId !== filterArea) return false;
      if (filterWeek !== "all" && row.weekNumber !== filterWeek) return false;
      if (filterSubItem !== "all" && row.subItemId !== filterSubItem) return false;
      if (!q) return true;

      const area = areaById.get(row.areaId);
      const haystack = [
        area ? localizedName({ name_en: area.nameEn, name_cn: area.nameCn }, lang) : "",
        localizedField(row.subItemNameEn, row.subItemNameCn, lang),
        localizedField(row.workTargetEn, row.workTargetCn, lang),
        localizedField(row.summaryEn, row.summaryCn, lang),
        localizedField(row.planEn, row.planCn, lang),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [lines, filterArea, filterWeek, filterSubItem, search, lang, areaById, isSummary]);

  const summarySubItemOptions = useMemo(() => {
    if (filterArea === "all") return subItems;
    return subItems.filter((item) => item.areaId === filterArea);
  }, [subItems, filterArea]);

  const handleFilterAreaChange = useCallback(
    (value: number | "all") => {
      setFilterArea(value);
      setFilterSubItem((current) => {
        if (current === "all" || value === "all") return current;
        const stillValid = subItems.some((item) => item.id === current && item.areaId === value);
        return stillValid ? current : "all";
      });
    },
    [subItems]
  );

  const areaWeekRows = useMemo(() => {
    if (isSummary) return [];
    const weekNumbers =
      filterWeek === "all" ? weekOptions : weekOptions.includes(filterWeek) ? [filterWeek] : [filterWeek];
    return buildAreaWeekReportRows({
      year,
      weekNumbers,
      lines: lines.filter((line) => {
        if (areaId != null && line.areaId !== areaId) return false;
        return filterWeek === "all" ? true : line.weekNumber === filterWeek;
      }),
    });
  }, [isSummary, weekOptions, filterWeek, year, lines, areaId]);

  const weekGroups = useMemo(
    () => (isSummary ? groupLinesByWeek(filteredLines, areas) : []),
    [isSummary, filteredLines, areas]
  );

  const summaryTableControls = useSummaryTableControls({
    year,
    weekGroups,
    areaById,
    attachmentMap,
    language,
  });

  const selectedArea = areaId != null ? areaById.get(areaId) ?? null : null;

  const openCreateWeek = (weekNumber: number) => {
    const existing = areaWeekRows.find((row) => row.weekNumber === weekNumber);
    if (existing && existing.status !== "none") {
      toastError(reportText("reportAlreadyExists", language));
      return;
    }
    setWeekFormMode("create");
    setWeekFormWeek(weekNumber);
    setWeekFormOpen(true);
  };

  const openEditWeek = (weekNumber: number) => {
    setWeekFormMode("edit");
    setWeekFormWeek(weekNumber);
    setWeekFormOpen(true);
  };

  const openViewWeek = (weekNumber: number) => {
    setWeekFormMode("view");
    setWeekFormWeek(weekNumber);
    setWeekFormOpen(true);
  };

  const jumpToToday = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentWeek = getWeekNumberForDate(now);
    if (year !== currentYear) setYear(currentYear);
    setFilterWeek(currentWeek);
  };

  const deleteWeekReport = async () => {
    if (!deleteWeekRow || areaId == null) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/report/week-lines?year=${deleteWeekRow.year}&week=${deleteWeekRow.weekNumber}&areaId=${areaId}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Delete failed");
      toastSuccess(reportText("deleteSuccess", language));
      setDeleteWeekRow(null);
      await loadLines();
    } catch (err) {
      toastError(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const submitWeek = async (weekNumber: number) => {
    if (!areaId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/report/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year,
          weekNumber,
          areaId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Submit failed");
      toastSuccess(reportText("submitSuccess", language));
      await loadLines();
    } catch (err) {
      toastError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const reopenWeek = async () => {
    if (!areaId || reopenWeekNumber == null) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/report/submissions/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year,
          weekNumber: reopenWeekNumber,
          areaId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Reopen failed");
      toastSuccess(reportText("reopenSuccess", language));
      setReopenWeekNumber(null);
      await loadLines();
    } catch (err) {
      toastError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWeekSaved = async () => {
    toastSuccess(reportText("saveWeekSuccess", language));
    await loadLines();
    await loadWeeks();
  };

  const summaryFilterPanelProps = {
    language,
    lang,
    year,
    onYearChange: setYear,
    filterArea,
    onFilterAreaChange: handleFilterAreaChange,
    filterWeek,
    onFilterWeekChange: setFilterWeek,
    filterSubItem,
    onFilterSubItemChange: setFilterSubItem,
    weekOptions,
    areas,
    subItems: summarySubItemOptions,
    search,
    onSearchChange: setSearch,
    tableControls: summaryTableControls,
    onFullView:
      !loading && !error ? () => setSummaryFullscreenOpen(true) : undefined,
  };

  const summaryContextSubtitle = [
    filterArea !== "all"
      ? localizedName(
          {
            name_en: areas.find((area) => area.id === filterArea)?.nameEn ?? "",
            name_cn: areas.find((area) => area.id === filterArea)?.nameCn ?? "",
          },
          lang
        )
      : null,
    filterWeek !== "all" ? `Week ${filterWeek}` : reportText("all", language),
    filterSubItem !== "all"
      ? localizedName(
          {
            name_en: subItems.find((item) => item.id === filterSubItem)?.nameEn ?? "",
            name_cn: subItems.find((item) => item.id === filterSubItem)?.nameCn ?? "",
          },
          lang
        )
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const listTitle = reportText("weeklyReportsFor", language)
    .replace(
      "{area}",
      selectedArea
        ? localizedName({ name_en: selectedArea.nameEn, name_cn: selectedArea.nameCn }, lang)
        : ""
    )
    .replace("{year}", String(year));

  return (
    <div
      className={
        isSummary
          ? "space-y-4"
          : "flex h-[calc(100dvh-var(--topbar-height)-2.5rem)] flex-col gap-4 overflow-hidden"
      }
    >
      {mode === "reports" ? (
        <div className="shrink-0 overflow-x-auto border-b border-border-subtle [-ms-overflow-style:none] [scrollbar-width:thin]">
          <div className="flex min-w-max gap-3 px-0.5 sm:gap-5">
            {areas.map((area) => {
              const active = activeTab === area.id;
              const color = areaColor(area.code);
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => setActiveTab(area.id)}
                  className={[
                    "relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap pb-3 pt-1 text-sm font-medium transition-colors",
                    active ? "text-text" : "text-text-muted hover:text-text",
                  ].join(" ")}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden
                  />
                  {localizedName({ name_en: area.nameEn, name_cn: area.nameCn }, lang)}
                  {active ? (
                    <span
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="shrink-0">
        {isSummary ? (
          <SummaryFilterPanel {...summaryFilterPanelProps} />
        ) : (
          <ReportFilterBar
            language={language}
            year={year}
            onYearChange={setYear}
            filterWeek={filterWeek}
            onFilterWeekChange={setFilterWeek}
            weekOptions={weekOptions}
            onToday={jumpToToday}
          />
        )}
      </div>

      {loading ? (
        <SkeletonTable />
      ) : null}

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{error}</div>
      ) : null}

      {!loading && !error ? (
        isSummary ? (
          <SummaryTable
            weekGroups={weekGroups}
            areaById={areaById}
            language={language}
            controls={summaryTableControls}
            attachmentMap={attachmentMap}
            onViewAttachments={openAttachmentsModal}
            wrapperClassName="overflow-auto rounded-xl border border-border-subtle bg-surface min-h-[32rem] max-h-[calc(100dvh-14rem)]"
          />
        ) : (
          <div className="min-h-0 flex-1">
            <WeekReportList
              language={language}
              lang={lang}
              title={listTitle}
              rows={areaWeekRows}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canSubmit={canSubmit}
              canReopen={canReopen}
              submitting={submitting}
              onAdd={openCreateWeek}
              onEdit={openEditWeek}
              onView={openViewWeek}
              onDelete={setDeleteWeekRow}
              onSubmit={(weekNumber) => void submitWeek(weekNumber)}
              onReopen={setReopenWeekNumber}
            />
          </div>
        )
      ) : null}

      {summaryFullscreenOpen ? (
        <SummaryFullViewWorkspace
          language={language}
          subtitle={summaryContextSubtitle}
          onExit={() => setSummaryFullscreenOpen(false)}
          filters={
            <SummaryFilterPanel
              {...summaryFilterPanelProps}
              fullViewActive
              onExitFullView={() => setSummaryFullscreenOpen(false)}
            />
          }
        >
          <SummaryTable
            weekGroups={weekGroups}
            areaById={areaById}
            language={language}
            controls={summaryTableControls}
            attachmentMap={attachmentMap}
            onViewAttachments={openAttachmentsModal}
            wrapperClassName="h-full overflow-auto rounded-xl border border-border-subtle bg-surface"
          />
        </SummaryFullViewWorkspace>
      ) : null}

      {weekFormOpen && areaId != null ? (
        <ReportWeekFormModal
          open={weekFormOpen}
          mode={weekFormMode}
          initialYear={year}
          initialWeekNumber={weekFormWeek}
          initialAreaId={areaId}
          areas={areas}
          subItems={subItems}
          weeks={weeks}
          canSave={
            weekFormMode === "view"
              ? false
              : weekFormMode === "create"
                ? canCreate
                : canUpdate
          }
          onClose={() => setWeekFormOpen(false)}
          onSaved={() => void handleWeekSaved()}
          onSubItemCreated={(item) => {
            setSubItems((prev) =>
              prev.some((s) => s.id === item.id) ? prev : [...prev, item]
            );
          }}
        />
      ) : null}

      {reopenWeekNumber != null ? (
        <ConfirmDialog
          title={reportText("reopen", language)}
          message={reportText("reopenConfirm", language)}
          confirmLabel={reportText("reopen", language)}
          busy={submitting}
          onConfirm={() => void reopenWeek()}
          onCancel={() => setReopenWeekNumber(null)}
        />
      ) : null}

      {deleteWeekRow ? (
        <ConfirmDialog
          title={reportText("delete", language)}
          message={reportText("deleteConfirm", language)}
          busy={deleting}
          onConfirm={() => void deleteWeekReport()}
          onCancel={() => setDeleteWeekRow(null)}
        />
      ) : null}

      <ReportAttachmentsModal
        open={attachmentsModalOpen}
        onClose={() => setAttachmentsModalOpen(false)}
        attachments={attachmentsModalItems}
        language={language}
        title={attachmentsModalTitle}
      />
    </div>
  );
}
