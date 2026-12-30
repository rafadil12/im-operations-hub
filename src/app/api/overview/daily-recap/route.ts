import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requireAnyPermission, requirePermission } from "@/lib/auth";
import { loadDailyRecap } from "@/lib/daily-recap/loadDailyRecap";
import { renderDailyRecapImage } from "@/lib/daily-recap/renderDailyRecapImage";
import { dailyRecapWebhookUrl, sendDailyRecap } from "@/lib/daily-recap/dailyRecapWeCom";
import type { DailyRecapMode } from "@/lib/daily-recap/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

function parseDateParam(raw: string | null | undefined): string | undefined | null {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return DATE_ONLY_RE.test(trimmed) ? trimmed : null;
}

function parseMonthParam(raw: string | null | undefined): string | undefined | null {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return YEAR_MONTH_RE.test(trimmed) ? trimmed : null;
}

function parseModeParam(raw: string | null | undefined): DailyRecapMode | null {
  if (!raw || !raw.trim()) return "daily";
  const normalized = raw.trim().toLowerCase();
  if (normalized === "daily" || normalized === "monthly") return normalized;
  return null;
}

/**
 * Preview the Daily (MTD + W1–W5) or Monthly (Full Month + MoM + 6-Month) recap:
 * - Default (`format=image`): returns the exact PNG card sent to WeCom (`image/png`)
 * - `format=json`: returns the structured recap metrics JSON
 * - `mode=daily` (default) or `mode=monthly`
 * - Optional `date=YYYY-MM-DD` (daily) or `month=YYYY-MM` (monthly)
 */
export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.overviewView);
  if (gate instanceof NextResponse) return gate;

  const sp = request.nextUrl.searchParams;
  const mode = parseModeParam(sp.get("mode"));
  if (!mode) {
    return NextResponse.json(
      { success: false, error: "Invalid mode. Use 'daily' or 'monthly'." },
      { status: 400 }
    );
  }

  const dateParam = parseDateParam(sp.get("date"));
  if (dateParam === null) {
    return NextResponse.json(
      { success: false, error: "Invalid date format. Use YYYY-MM-DD." },
      { status: 400 }
    );
  }

  const monthParam = parseMonthParam(sp.get("month"));
  if (monthParam === null) {
    return NextResponse.json(
      { success: false, error: "Invalid month format. Use YYYY-MM." },
      { status: 400 }
    );
  }

  try {
    const data = await loadDailyRecap({ mode, recapDate: dateParam, month: monthParam });
    if (sp.get("format") === "json") {
      return NextResponse.json(
        { success: true, data },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const image = await renderDailyRecapImage(data);
    const filename =
      mode === "monthly"
        ? `im-monthly-recap-${data.monthLabel}.png`
        : `im-daily-recap-${data.recapDate}.png`;

    return new NextResponse(new Uint8Array(image), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/overview/daily-recap failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to generate recap.",
      },
      { status: 500 }
    );
  }
}

/**
 * Trigger sending the Daily or Monthly recap PNG card + link to WeCom.
 * Admin-only endpoint; optional `mode=daily|monthly`, `date=YYYY-MM-DD`, `month=YYYY-MM`.
 */
export async function POST(request: NextRequest) {
  const gate = await requireAnyPermission([
    PERMISSIONS.settingsAccess,
    PERMISSIONS.adminAccountsManage,
    PERMISSIONS.adminRolesManage,
  ]);
  if (gate instanceof NextResponse) return gate;

  let bodyMode: string | undefined;
  let bodyDate: string | undefined;
  let bodyMonth: string | undefined;
  try {
    const text = await request.text();
    if (text.trim()) {
      const parsed = JSON.parse(text) as {
        mode?: unknown;
        date?: unknown;
        month?: unknown;
      };
      if (typeof parsed?.mode === "string") bodyMode = parsed.mode;
      if (typeof parsed?.date === "string") bodyDate = parsed.date;
      if (typeof parsed?.month === "string") bodyMonth = parsed.month;
    }
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const sp = request.nextUrl.searchParams;
  const mode = parseModeParam(sp.get("mode") ?? bodyMode);
  if (!mode) {
    return NextResponse.json(
      { success: false, error: "Invalid mode. Use 'daily' or 'monthly'." },
      { status: 400 }
    );
  }

  if (!dailyRecapWebhookUrl(mode)) {
    return NextResponse.json(
      {
        success: false,
        error: "ECOM_DAILY_RECAP (or WECOM_DAILY_RECAP) is not configured.",
      },
      { status: 400 }
    );
  }

  const dateParam = parseDateParam(sp.get("date") ?? bodyDate);
  if (dateParam === null) {
    return NextResponse.json(
      { success: false, error: "Invalid date format. Use YYYY-MM-DD." },
      { status: 400 }
    );
  }

  const monthParam = parseMonthParam(sp.get("month") ?? bodyMonth);
  if (monthParam === null) {
    return NextResponse.json(
      { success: false, error: "Invalid month format. Use YYYY-MM." },
      { status: 400 }
    );
  }

  try {
    const result = await sendDailyRecap({ mode, recapDate: dateParam, month: monthParam });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("POST /api/overview/daily-recap failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to send recap.",
      },
      { status: 500 }
    );
  }
}
