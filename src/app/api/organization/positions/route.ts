import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAnyPermission, requirePermission } from "@/lib/auth";
import { execute, query } from "@/lib/db";

type PositionRow = {
  id: number;
  name_en: string;
  name_cn: string | null;
  division_id: number | null;
  division_name_en: string | null;
  division_name_cn: string | null;
  level: number;
  is_active: number | boolean;
  employee_count: number;
};

function parseOptionalInt(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const numberValue = Number(value);
  return Number.isInteger(numberValue) ? numberValue : null;
}

function parseRequiredText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export async function GET(_request: NextRequest) {
  const gate = await requireAnyPermission([
    PERMISSIONS.organizationEmployeeRead,
    PERMISSIONS.organizationPositionManage,
    PERMISSIONS.adminAccountsManage,
  ]);
  if (gate instanceof NextResponse) return gate;

  try {
    const includeInactive =
      _request.nextUrl.searchParams.get("include_inactive") === "1";

    const rows = await query<PositionRow[]>(
      `
      SELECT
        p.id,
        p.name_en,
        p.name_cn,
        p.division_id,
        d.name_en AS division_name_en,
        d.name_cn AS division_name_cn,
        p.level,
        p.is_active,
        (
          SELECT COUNT(*)
          FROM employee_organization eo
          WHERE eo.position_id = p.id
        ) AS employee_count
      FROM positions p
      LEFT JOIN divisions d
        ON d.id = p.division_id
      WHERE ${includeInactive ? "1=1" : "p.is_active = 1"}
      ORDER BY p.level ASC, COALESCE(d.name_en, ''), p.name_en ASC
      `,
    );

    const divisions = await query<
      { id: number; name_en: string | null; name_cn: string | null }[]
    >(`SELECT id, name_en, name_cn FROM divisions ORDER BY name_en`);

    return NextResponse.json({ data: rows, divisions });
  } catch (error) {
    console.error("GET /api/organization/positions failed", error);
    return NextResponse.json(
      { error: "Failed to load positions." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationPositionManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = await request.json();
    const nameEn = parseRequiredText(body.name_en);
    const nameCn = parseRequiredText(body.name_cn);
    const divisionId = parseOptionalInt(body.division_id);
    const level = parseOptionalInt(body.level);

    if (!nameEn) {
      return NextResponse.json({ error: "name_en is required." }, { status: 400 });
    }
    if (level == null || level < 1) {
      return NextResponse.json(
        { error: "level must be an integer >= 1." },
        { status: 400 },
      );
    }

    if (divisionId != null) {
      const divisions = await query<{ id: number }[]>(
        `SELECT id FROM divisions WHERE id = ? LIMIT 1`,
        [divisionId],
      );
      if (!divisions.length) {
        return NextResponse.json({ error: "Division was not found." }, { status: 400 });
      }
    }

    const result = await execute(
      `
      INSERT INTO positions (name_en, name_cn, division_id, level, is_active)
      VALUES (?, ?, ?, ?, 1)
      `,
      [nameEn, nameCn, divisionId, level],
    );

    return NextResponse.json({ ok: true, id: result.insertId }, { status: 201 });
  } catch (error) {
    console.error("POST /api/organization/positions failed", error);
    return NextResponse.json(
      { error: "Failed to create position." },
      { status: 500 },
    );
  }
}
