import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { query } from "@/lib/db";

type RouteContext = {
  params: Promise<{ id: string }>;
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

export async function PUT(request: NextRequest, context: RouteContext) {
  const gate = await requirePermission(PERMISSIONS.organizationPositionManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid position id." }, { status: 400 });
    }

    const body = await request.json();
    const nameEn = parseRequiredText(body.name_en);
    const nameCn = parseRequiredText(body.name_cn);
    const divisionId = parseOptionalInt(body.division_id);
    const level = parseOptionalInt(body.level);
    const isActive =
      body.is_active === false || body.is_active === 0 || body.is_active === "0"
        ? 0
        : 1;

    if (!nameEn) {
      return NextResponse.json({ error: "name_en is required." }, { status: 400 });
    }
    if (level == null || level < 1) {
      return NextResponse.json(
        { error: "level must be an integer >= 1." },
        { status: 400 },
      );
    }

    const existing = await query<{ id: number }[]>(
      `SELECT id FROM positions WHERE id = ? LIMIT 1`,
      [id],
    );
    if (!existing.length) {
      return NextResponse.json({ error: "Position not found." }, { status: 404 });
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

    await query(
      `
      UPDATE positions
      SET name_en = ?, name_cn = ?, division_id = ?, level = ?, is_active = ?
      WHERE id = ?
      `,
      [nameEn, nameCn, divisionId, level, isActive, id],
    );

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    console.error("PUT /api/organization/positions/[id] failed", error);
    return NextResponse.json(
      { error: "Failed to update position." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const gate = await requirePermission(PERMISSIONS.organizationPositionManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid position id." }, { status: 400 });
    }

    const existing = await query<{ id: number }[]>(
      `SELECT id FROM positions WHERE id = ? LIMIT 1`,
      [id],
    );
    if (!existing.length) {
      return NextResponse.json({ error: "Position not found." }, { status: 404 });
    }

    const usage = await query<{ total: number }[]>(
      `
      SELECT COUNT(*) AS total
      FROM employee_organization
      WHERE position_id = ?
      `,
      [id],
    );
    if (Number(usage[0]?.total ?? 0) > 0) {
      await query(`UPDATE positions SET is_active = 0 WHERE id = ?`, [id]);
      return NextResponse.json(
        {
          ok: true,
          action: "deactivated",
          error:
            "Position is still assigned to employees, so it was deactivated instead of deleted.",
        },
        { status: 409 },
      );
    }

    await query(`DELETE FROM positions WHERE id = ?`, [id]);
    return NextResponse.json({ ok: true, action: "deleted" });
  } catch (error) {
    console.error("DELETE /api/organization/positions/[id] failed", error);
    return NextResponse.json(
      { error: "Failed to delete position." },
      { status: 500 },
    );
  }
}
