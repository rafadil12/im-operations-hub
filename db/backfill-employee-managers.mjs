/**
 * Fill empty employee_organization.manager_id from position level rules.
 *
 * Usage:
 *   node --env-file=.env.local db/backfill-employee-managers.mjs --dry-run
 *   node --env-file=.env.local db/backfill-employee-managers.mjs
 */
import mysql from "mysql2/promise";

const dryRun = process.argv.includes("--dry-run");

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

function preferActive(candidates) {
  if (!candidates.length) return null;
  return [...candidates].sort((left, right) => {
    const rank = (status) => (status === "Active" ? 0 : 1);
    const byStatus = rank(left.employment_status) - rank(right.employment_status);
    if (byStatus !== 0) return byStatus;
    return Number(left.user_id) - Number(right.user_id);
  })[0];
}

function suggestManager(member, members) {
  const level = member.position_level;
  if (level == null || !Number.isFinite(Number(level))) return null;

  const higher = members.filter(
    (candidate) =>
      Number(candidate.user_id) !== Number(member.user_id) &&
      candidate.position_level != null &&
      Number(candidate.position_level) < Number(level),
  );
  if (!higher.length) return null;

  const nearestLevel = Math.max(
    ...higher.map((candidate) => Number(candidate.position_level)),
  );
  const nearest = higher.filter(
    (candidate) => Number(candidate.position_level) === nearestLevel,
  );
  const scoped =
    member.division_id == null
      ? nearest
      : nearest.filter(
          (candidate) =>
            candidate.division_id == null ||
            Number(candidate.division_id) === Number(member.division_id),
        );
  return preferActive(scoped);
}

const [rows] = await conn.query(
  `
  SELECT
    eo.id AS eo_id,
    u.id AS user_id,
    u.employee_no,
    u.name_en,
    eo.manager_id,
    eo.employment_status,
    p.level AS position_level,
    COALESCE(p.division_id, u.division_id) AS division_id,
    p.name_en AS position_name_en
  FROM employee_organization eo
  INNER JOIN users u ON u.id = eo.user_id
  LEFT JOIN positions p ON p.id = eo.position_id
  WHERE u.employee_no <> 'SUPERADMIN'
  ORDER BY u.employee_no ASC
  `,
);

const members = rows;
let updated = 0;
let skipped = 0;

for (const row of members) {
  if (row.manager_id != null) {
    skipped += 1;
    continue;
  }

  const suggested = suggestManager(row, members);
  if (!suggested) {
    console.log(
      `skip ${row.employee_no} (${row.position_name_en ?? "no position"}): no manager candidate`,
    );
    skipped += 1;
    continue;
  }

  console.log(
    `${dryRun ? "would set" : "set"} ${row.employee_no} manager -> ${suggested.employee_no} (${suggested.name_en ?? suggested.employee_no})`,
  );

  if (!dryRun) {
    await conn.query(
      `
      UPDATE employee_organization
      SET manager_id = ?
      WHERE id = ? AND manager_id IS NULL
      `,
      [suggested.user_id, row.eo_id],
    );
  }
  updated += 1;
}

console.log(
  dryRun
    ? `Dry run complete. Would update ${updated}, skipped ${skipped}.`
    : `Backfill complete. Updated ${updated}, skipped ${skipped}.`,
);

await conn.end();
