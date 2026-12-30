import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { isFixedTemplateCode } from "@/lib/organization/shiftTemplate";

export const dynamic = "force-dynamic";

type TemplateRow = {
  employee_no: string;
  weekday: number;
  shift_code: string;
};

export async function GET() {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const rows = await query<TemplateRow[]>(
      `
        SELECT employee_no, weekday, shift_code
        FROM shift_fixed_templates
        ORDER BY employee_no, weekday
      `,
    );
    return NextResponse.json(
      { success: true, data: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to load shift templates:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to load shift templates.",
      },
      { status: 500 },
    );
  }
}

/**
 * Replace the whole weekly template of one employee.
 * Body: { employee_no: string, days: { "0": "N" | null, ..., "6": "D" | null } }
 * A null or empty day removes that weekday row.
 */
export async function PUT(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftTemplateManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      employee_no?: unknown;
      days?: Record<string, unknown>;
    };
    const employeeNo = typeof body.employee_no === "string" ? body.employee_no.trim() : "";
    if (!employeeNo) {
      return NextResponse.json(
        { success: false, error: "employee_no is required." },
        { status: 400 },
      );
    }

    const entries: { weekday: number; shiftCode: string }[] = [];
    for (const [key, value] of Object.entries(body.days ?? {})) {
      const weekday = Number(key);
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
        return NextResponse.json(
          { success: false, error: `Invalid weekday: ${key}` },
          { status: 400 },
        );
      }
      if (value == null || value === "") continue;
      if (!isFixedTemplateCode(value)) {
        return NextResponse.json(
          { success: false, error: `Invalid shift code for weekday ${key}.` },
          { status: 400 },
        );
      }
      entries.push({ weekday, shiftCode: value });
    }

    await withTransaction(async (conn) => {
      await conn.query("DELETE FROM shift_fixed_templates WHERE employee_no = ?", [employeeNo]);
      for (const entry of entries) {
        await conn.query(
          "INSERT INTO shift_fixed_templates (employee_no, weekday, shift_code) VALUES (?, ?, ?)",
          [employeeNo, entry.weekday, entry.shiftCode],
        );
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to save shift template:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to save shift template.",
      },
      { status: 500 },
    );
  }
}
