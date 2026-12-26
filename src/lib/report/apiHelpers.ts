import { NextResponse } from "next/server";
import type { ReportLine, ReportLineRow } from "./types";
import { parseCompletionRate } from "./weekCalendar";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export function mapReportLineRow(row: ReportLineRow): ReportLine {
  return {
    id: Number(row.id),
    weekId: Number(row.week_id),
    areaId: Number(row.area_id),
    subItemId: row.sub_item_id != null ? Number(row.sub_item_id) : null,
    subItemNameEn: row.sub_item_name_en,
    subItemNameCn: row.sub_item_name_cn,
    workTargetEn: row.work_target_en,
    workTargetCn: row.work_target_cn,
    weeklyCompletionRate: parseCompletionRate(row.weekly_completion_rate),
    summaryEn: row.summary_en,
    summaryCn: row.summary_cn,
    planEn: row.plan_en,
    planCn: row.plan_cn,
    sortOrder: Number(row.sort_order ?? 0),
    year: row.year != null ? Number(row.year) : undefined,
    weekNumber: row.week_number != null ? Number(row.week_number) : undefined,
    submissionStatus: row.submission_status ?? null,
    updatedAt: row.line_updated_at != null ? String(row.line_updated_at) : null,
    submittedAt: row.submitted_at != null ? String(row.submitted_at) : null,
    submittedByLabel: row.submitted_by_label ?? null,
    createdByLabel: row.created_by_label ?? null,
    updatedByLabel: row.updated_by_label ?? null,
    reportCreatedAt: row.report_created_at != null ? String(row.report_created_at) : null,
    reportUpdatedAt: row.report_updated_at != null ? String(row.report_updated_at) : null,
  };
}

export function hasTextPair(en: string, cn: string): boolean {
  return Boolean(en.trim() || cn.trim());
}

export function parsePositiveInt(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

/**
 * Optional `areaId` query value.
 * Missing/blank means "all areas" (Summary). A present but invalid value is rejected
 * so `areaId=0` cannot silently drop the area filter.
 */
export function parseOptionalAreaId(
  raw: string | null | undefined
): { ok: true; areaId?: number } | { ok: false } {
  if (raw == null || raw.trim() === "") return { ok: true };
  const areaId = parsePositiveInt(raw);
  if (!areaId) return { ok: false };
  return { ok: true, areaId };
}

export function parseYear(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num >= 2000 && num <= 2100 ? num : null;
}

export function parseWeekNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num >= 1 && num <= 53 ? num : null;
}
