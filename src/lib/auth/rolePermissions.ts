import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { withRequiredPermissions } from "./permissionDependencies";

/** Expands role permission ids with the permissions they depend on. */
export async function withRequiredPermissionIds(ids: number[]): Promise<number[]> {
  if (ids.length === 0) return ids;
  const rows = await query<RowDataPacket[]>("SELECT id, code FROM access_permissions");
  const codeById = new Map(rows.map((row) => [Number(row.id), String(row.code)]));
  const idByCode = new Map(rows.map((row) => [String(row.code), Number(row.id)]));
  const codes = ids.flatMap((id) => codeById.get(id) ?? []);
  const result = new Set(ids);
  for (const code of withRequiredPermissions(codes)) {
    const id = idByCode.get(code);
    if (id !== undefined) result.add(id);
  }
  return [...result];
}
