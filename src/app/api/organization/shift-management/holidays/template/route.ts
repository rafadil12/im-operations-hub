import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { PERMISSIONS, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftHolidayManage);
  if (gate instanceof NextResponse) return gate;

  const isCn = request.nextUrl.searchParams.get("lang") === "cn";

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(isCn ? "国家法定节假日" : "National Holidays");

  sheet.columns = [
    { header: isCn ? "日期 (YYYY-MM-DD)" : "Date (YYYY-MM-DD)", key: "date", width: 22 },
    { header: isCn ? "名称 (英文)" : "Name (EN)", key: "name_en", width: 38 },
    { header: isCn ? "名称 (中文)" : "Name (CN)", key: "name_cn", width: 30 },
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
  const asciiName = isCn
    ? "national_holidays_template_cn.xlsx"
    : "National_Holidays_Template.xlsx";
  const utf8Name = isCn ? "国家法定节假日导入模板.xlsx" : "National_Holidays_Template.xlsx";

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`,
      "Cache-Control": "no-store",
    },
  });
}
