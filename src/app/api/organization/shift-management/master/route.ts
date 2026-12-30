import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { execute, query } from "@/lib/db";

export const dynamic = "force-dynamic";

type ShiftMasterRow = {
  id: number;
  shift_code: string;
  shift_name_en: string;
  shift_name_cn: string | null;
  start_time: string;
  end_time: string;
  paid_hours: number;
  break_minutes: number;
  ot_start_time: string | null;
  shift_category: string;
  effective_from: string | null;
  is_active: number;
  disabled_from: string | null;
};

function isValidTime(value: unknown): value is string {
  return typeof value === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(value.trim());
}

function normalizeTime(value: string): string {
  const trimmed = value.trim();
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

function normalizeDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRead);
  if (gate instanceof NextResponse) return gate;

  const includeInactive = request.nextUrl.searchParams.get("includeInactive") === "1";

  try {
    const rows = await query<ShiftMasterRow[]>(
      `
        SELECT
          id,
          shift_code,
          shift_name_en,
          shift_name_cn,
          TIME_FORMAT(start_time, '%H:%i') AS start_time,
          TIME_FORMAT(end_time, '%H:%i') AS end_time,
          paid_hours,
          break_minutes,
          TIME_FORMAT(ot_start_time, '%H:%i') AS ot_start_time,
          shift_category,
          effective_from,
          is_active,
          disabled_from
        FROM shift_masters
        ${includeInactive ? "" : "WHERE is_active = 1"}
        ORDER BY
          is_active DESC,
          CASE WHEN shift_category = 'ROTATION' THEN 0 ELSE 1 END,
          id ASC
      `,
    );

    return NextResponse.json(
      { success: true, data: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load shift masters:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to load shift masters.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const shiftCode = String(body.shift_code ?? "").trim().toUpperCase();
    const shiftNameEn = String(body.shift_name_en ?? "").trim();
    const shiftNameCn = String(body.shift_name_cn ?? "").trim() || null;
    const shiftCategory =
      String(body.shift_category ?? "REGULAR").trim().toUpperCase() === "ROTATION"
        ? "ROTATION"
        : "REGULAR";
    const paidHours = Number(body.paid_hours);
    const breakMinutes = Number(body.break_minutes ?? 0);
    const effectiveFrom = normalizeDate(body.effective_from) ?? "2027-01-01";

    if (!shiftCode || shiftCode.length > 30) {
      return NextResponse.json(
        { success: false, error: "Shift code is required (max 30 chars)." },
        { status: 400 },
      );
    }
    if (!shiftNameEn) {
      return NextResponse.json(
        { success: false, error: "Shift name (EN) is required." },
        { status: 400 },
      );
    }
    if (!isValidTime(body.start_time) || !isValidTime(body.end_time)) {
      return NextResponse.json(
        { success: false, error: "Valid start_time and end_time (HH:MM) are required." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(paidHours) || paidHours < 0 || paidHours > 24) {
      return NextResponse.json(
        { success: false, error: "paid_hours must be between 0 and 24." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(breakMinutes) || breakMinutes < 0 || breakMinutes > 480) {
      return NextResponse.json(
        { success: false, error: "break_minutes must be between 0 and 480." },
        { status: 400 },
      );
    }
    const otStartTime = isValidTime(body.ot_start_time) ? normalizeTime(body.ot_start_time) : null;

    const existing = await query<{ id: number }[]>(
      `SELECT id FROM shift_masters WHERE shift_code = ? LIMIT 1`,
      [shiftCode],
    );
    if (existing.length > 0) {
      return NextResponse.json(
        { success: false, error: `Shift code "${shiftCode}" already exists.` },
        { status: 409 },
      );
    }

    await execute(
      `
        INSERT INTO shift_masters (
          shift_code,
          shift_name_en,
          shift_name_cn,
          start_time,
          end_time,
          paid_hours,
          break_minutes,
          ot_start_time,
          shift_category,
          effective_from,
          is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `,
      [
        shiftCode,
        shiftNameEn,
        shiftNameCn,
        normalizeTime(body.start_time),
        normalizeTime(body.end_time),
        paidHours,
        Math.round(breakMinutes),
        otStartTime,
        shiftCategory,
        effectiveFrom,
      ],
    );

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("Failed to create shift master:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create shift master.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid shift id is required." },
        { status: 400 },
      );
    }

    const existing = await query<ShiftMasterRow[]>(
      `SELECT id, is_active FROM shift_masters WHERE id = ? LIMIT 1`,
      [id],
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Shift not found." }, { status: 404 });
    }

    // Toggle active status only
    if (typeof body.is_active === "boolean" || body.is_active === 0 || body.is_active === 1) {
      const nextActive = body.is_active === true || body.is_active === 1 ? 1 : 0;
      const disabledFrom = nextActive === 1
        ? null
        : (normalizeDate(body.disabled_from) ?? new Date().toISOString().slice(0, 10));

      if (body.shift_name_en === undefined && body.start_time === undefined) {
        await execute(
          `UPDATE shift_masters SET is_active = ?, disabled_from = ? WHERE id = ?`,
          [nextActive, disabledFrom, id],
        );
        return NextResponse.json({ success: true });
      }
    }

    const shiftNameEn = String(body.shift_name_en ?? "").trim();
    const shiftNameCn = String(body.shift_name_cn ?? "").trim() || null;
    const paidHours = Number(body.paid_hours);
    const breakMinutes = Number(body.break_minutes ?? 0);
    const effectiveFrom = normalizeDate(body.effective_from);

    if (!shiftNameEn) {
      return NextResponse.json(
        { success: false, error: "Shift name (EN) is required." },
        { status: 400 },
      );
    }
    if (!isValidTime(body.start_time) || !isValidTime(body.end_time)) {
      return NextResponse.json(
        { success: false, error: "Valid start_time and end_time (HH:MM) are required." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(paidHours) || paidHours < 0 || paidHours > 24) {
      return NextResponse.json(
        { success: false, error: "paid_hours must be between 0 and 24." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(breakMinutes) || breakMinutes < 0 || breakMinutes > 480) {
      return NextResponse.json(
        { success: false, error: "break_minutes must be between 0 and 480." },
        { status: 400 },
      );
    }
    const otStartTime = isValidTime(body.ot_start_time) ? normalizeTime(body.ot_start_time) : null;

    await execute(
      `
        UPDATE shift_masters
        SET
          shift_name_en = ?,
          shift_name_cn = ?,
          start_time = ?,
          end_time = ?,
          paid_hours = ?,
          break_minutes = ?,
          ot_start_time = ?,
          effective_from = ?
        WHERE id = ?
      `,
      [
        shiftNameEn,
        shiftNameCn,
        normalizeTime(body.start_time),
        normalizeTime(body.end_time),
        paidHours,
        Math.round(breakMinutes),
        otStartTime,
        effectiveFrom,
        id,
      ],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update shift master:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to update shift master.",
      },
      { status: 500 },
    );
  }
}
