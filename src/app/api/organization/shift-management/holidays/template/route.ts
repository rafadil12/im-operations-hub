import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { PERMISSIONS, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requirePermission(PERMISSIONS.organizationShiftHolidayManage);
  if (gate instanceof NextResponse) return gate;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Holidays");

  sheet.columns = [
    { header: "Date (YYYY-MM-DD)", key: "date", width: 20 },
    { header: "Name (EN)", key: "name_en", width: 38 },
    { header: "Name (CN)", key: "name_cn", width: 30 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
  });

  sheet.addRow({
    date: "2027-01-01",
    name_en: "New Year's Day",
    name_cn: "元旦",
  });
  sheet.addRow({
    date: "2027-08-17",
    name_en: "Independence Day",
    name_cn: "独立日",
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="national_holidays_template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
