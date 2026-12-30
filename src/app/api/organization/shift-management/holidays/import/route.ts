import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { execute } from "@/lib/db";
import { isValidHolidayDate } from "@/lib/organization/publicHolidays";

export const dynamic = "force-dynamic";

function extractCellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text.trim();
  }
  if (typeof value === "object" && "result" in value) {
    return extractCellText(value.result as ExcelJS.CellValue);
  }
  return String(value).trim();
}

function normalizeDateCell(value: ExcelJS.CellValue): string | null {
  const raw = extractCellText(value);
  if (!raw) return null;
  if (isValidHolidayDate(raw)) return raw;

  // Support DD/MM/YYYY or YYYY/MM/DD
  const slash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const candidate = `${slash[3]}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;
    return isValidHolidayDate(candidate) ? candidate : null;
  }
  const isoSlash = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (isoSlash) {
    const candidate = `${isoSlash[1]}-${isoSlash[2].padStart(2, "0")}-${isoSlash[3].padStart(2, "0")}`;
    return isValidHolidayDate(candidate) ? candidate : null;
  }
  return null;
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftHolidayManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Excel file is required." },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      return NextResponse.json(
        { success: false, error: "Workbook has no worksheet." },
        { status: 400 },
      );
    }

    const rowsToUpsert: { date: string; nameEn: string; nameCn: string | null }[] = [];
    const errors: string[] = [];

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // header
      const rawDate = row.getCell(1).value;
      const nameEn = extractCellText(row.getCell(2).value);
      const nameCn = extractCellText(row.getCell(3).value) || null;

      if (!rawDate && !nameEn && !nameCn) return; // blank row

      const date = normalizeDateCell(rawDate);
      if (!date) {
        errors.push(`Row ${rowNumber}: invalid date.`);
        return;
      }
      if (!nameEn) {
        errors.push(`Row ${rowNumber}: Name (EN) is required.`);
        return;
      }
      rowsToUpsert.push({ date, nameEn, nameCn });
    });

    if (rowsToUpsert.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: errors[0] ?? "No valid holiday rows found in file.",
          errors,
        },
        { status: 400 },
      );
    }

    const actorId = gate.account?.id ?? null;
    for (const item of rowsToUpsert) {
      await execute(
        `
          INSERT INTO public_holidays (holiday_date, name_en, name_cn, updated_by)
          VALUES (?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            name_en = VALUES(name_en),
            name_cn = VALUES(name_cn),
            updated_by = VALUES(updated_by),
            updated_at = CURRENT_TIMESTAMP
        `,
        [item.date, item.nameEn, item.nameCn, actorId],
      );
    }

    return NextResponse.json({
      success: true,
      imported: rowsToUpsert.length,
      errors,
    });
  } catch (error) {
    console.error("POST /api/organization/shift-management/holidays/import failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to import holidays.",
      },
      { status: 500 },
    );
  }
}
