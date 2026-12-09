/**
 * Test-only leave unification:
 * 1) Copy leave tables from production into the test DB
 * 2) Create attendance_leave_permissions_request
 * 3) Backfill Pending / Approved / Rejected into the unified table
 *
 * Usage:
 *   node db/migrate-leave-unified-test.mjs
 *
 * Reads:
 *   .env.production.local  (source, read-only)
 *   .env.test.local        (target)
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import mysql from "mysql2/promise";

const ROOT = resolve(import.meta.dirname, "..");
const SOURCE_TABLES = [
  "attendance_leave_pending",
  "attendance_leave_requests",
  "attendance_leave_history",
];
const TARGET_TABLE = "attendance_leave_permissions_request";

function loadEnvFile(fileName) {
  const text = readFileSync(resolve(ROOT, fileName), "utf8");
  const env = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function dbConfig(env) {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT ? Number(env.DB_PORT) : 3306,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    multipleStatements: true,
    dateStrings: true,
  };
}

function assertTestTarget(env) {
  const name = String(env.DB_NAME ?? "").toLowerCase();
  const host = String(env.DB_HOST ?? "").toLowerCase();
  if (!name.includes("test")) {
    throw new Error(`Refusing to write: target DB_NAME "${env.DB_NAME}" does not look like test.`);
  }
  if (host && host !== "127.0.0.1" && host !== "localhost" && !host.includes("test")) {
    console.warn(`Warning: target host is ${env.DB_HOST}`);
  }
}

function sqlString(value) {
  if (value === null || value === undefined) return "NULL";
  if (value instanceof Date) {
    const iso = value.toISOString().slice(0, 19).replace("T", " ");
    return mysql.escape(iso);
  }
  return mysql.escape(value);
}

function padSeq(n, width = 5) {
  return String(n).padStart(width, "0");
}

function requestNoFor(createdAt, seq) {
  const year = String(createdAt ?? "").slice(0, 4);
  const y = /^\d{4}$/.test(year) ? year : "0000";
  return `LV-${y}-${padSeq(seq)}`;
}

async function copyTable(prod, test, table, sourceDbName) {
  const [cols] = await prod.query(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [sourceDbName, table],
  );
  const columnNames = cols.map((c) => c.COLUMN_NAME);
  if (!columnNames.length) {
    throw new Error(`Source table missing: ${table}`);
  }

  const [rows] = await prod.query(`SELECT * FROM \`${table}\``);
  await test.query(`DELETE FROM \`${table}\``);

  if (!rows.length) {
    console.log(`Copied ${table}: 0 rows`);
    return 0;
  }

  const colSql = columnNames.map((name) => `\`${name}\``).join(", ");
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = chunk
      .map((row) => `(${columnNames.map((name) => sqlString(row[name])).join(", ")})`)
      .join(",\n");
    await test.query(`INSERT INTO \`${table}\` (${colSql}) VALUES ${values}`);
  }

  console.log(`Copied ${table}: ${rows.length} rows`);
  return rows.length;
}

async function ensureTargetTable(test) {
  await test.query(`
    CREATE TABLE IF NOT EXISTS \`${TARGET_TABLE}\` (
      \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      \`request_no\` VARCHAR(32) NOT NULL,
      \`legacy_source\` ENUM('pending','final','history') NULL,
      \`legacy_id\` BIGINT UNSIGNED NULL,
      \`employee_no\` VARCHAR(50) NOT NULL,
      \`request_date\` DATE NOT NULL,
      \`request_type\` ENUM('AL','MC','UPL','OT','ALPA','NO_ATTENDANCE') NOT NULL,
      \`oa_number\` VARCHAR(100) NULL,
      \`no_attendance_type\` ENUM('NO_CHECK_IN','NO_CHECK_OUT','NO_CHECK_IN_OUT') NULL,
      \`start_time\` TIME NULL,
      \`end_time\` TIME NULL,
      \`reason\` TEXT NOT NULL,
      \`rejection_reason\` TEXT NULL,
      \`status\` ENUM('Pending','Approved','Rejected') NOT NULL,
      \`created_by\` VARCHAR(50) NULL,
      \`approved_by\` VARCHAR(50) NULL,
      \`approved_at\` DATETIME NULL,
      \`rejected_by\` VARCHAR(50) NULL,
      \`rejected_at\` DATETIME NULL,
      \`created_at\` DATETIME NOT NULL,
      \`updated_at\` DATETIME NOT NULL,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uk_leave_permissions_request_no\` (\`request_no\`),
      UNIQUE KEY \`uk_leave_permissions_legacy\` (\`legacy_source\`, \`legacy_id\`),
      KEY \`idx_leave_permissions_employee_date\` (\`employee_no\`, \`request_date\`),
      KEY \`idx_leave_permissions_status\` (\`status\`),
      KEY \`idx_leave_permissions_created_at\` (\`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  console.log(`Ensured table ${TARGET_TABLE}`);
}

async function migrateUnified(test) {
  await test.query(`DELETE FROM \`${TARGET_TABLE}\``);

  const [pending] = await test.query(`SELECT * FROM attendance_leave_pending`);
  const [finalRows] = await test.query(`SELECT * FROM attendance_leave_requests`);
  const [history] = await test.query(`SELECT * FROM attendance_leave_history`);

  const unified = [];

  for (const row of pending) {
    unified.push({
      legacy_source: "pending",
      legacy_id: row.id,
      employee_no: row.employee_no,
      request_date: row.request_date,
      request_type: row.request_type,
      oa_number: row.oa_number ?? null,
      no_attendance_type: row.no_attendance_type ?? null,
      start_time: row.start_time ?? null,
      end_time: row.end_time ?? null,
      reason: row.reason ?? "",
      rejection_reason: null,
      status: "Pending",
      created_by: row.created_by ?? null,
      approved_by: null,
      approved_at: null,
      rejected_by: null,
      rejected_at: null,
      created_at: row.created_at,
      updated_at: row.updated_at ?? row.created_at,
    });
  }

  for (const row of finalRows) {
    const status = String(row.status ?? "Approved");
    unified.push({
      legacy_source: "final",
      legacy_id: row.id,
      employee_no: row.employee_no,
      request_date: row.request_date,
      request_type: row.request_type,
      oa_number: row.oa_number ?? null,
      no_attendance_type: row.no_attendance_type ?? null,
      start_time: row.start_time ?? null,
      end_time: row.end_time ?? null,
      reason: row.reason ?? "",
      rejection_reason: null,
      status: status === "Pending" || status === "Rejected" ? status : "Approved",
      created_by: row.created_by ?? null,
      approved_by: row.approved_by ?? null,
      approved_at: row.approved_at ?? null,
      rejected_by: null,
      rejected_at: null,
      created_at: row.created_at,
      updated_at: row.updated_at ?? row.created_at,
    });
  }

  for (const row of history) {
    unified.push({
      legacy_source: "history",
      legacy_id: row.id,
      employee_no: row.employee_no,
      request_date: row.request_date,
      request_type: row.request_type,
      oa_number: row.oa_number ?? null,
      no_attendance_type: row.no_attendance_type ?? null,
      start_time: row.start_time ?? null,
      end_time: row.end_time ?? null,
      reason: row.reason ?? "",
      rejection_reason: row.rejection_reason ?? null,
      status: "Rejected",
      created_by: row.created_by ?? null,
      approved_by: null,
      approved_at: null,
      rejected_by: row.rejected_by ?? null,
      rejected_at: row.rejected_at ?? null,
      created_at: row.created_at,
      updated_at: row.rejected_at ?? row.created_at,
    });
  }

  unified.sort((a, b) => {
    const aAt = String(a.created_at ?? "");
    const bAt = String(b.created_at ?? "");
    if (aAt !== bAt) return aAt.localeCompare(bAt);
    const sourceRank = { pending: 1, final: 2, history: 3 };
    const aSource = sourceRank[a.legacy_source] ?? 9;
    const bSource = sourceRank[b.legacy_source] ?? 9;
    if (aSource !== bSource) return aSource - bSource;
    return Number(a.legacy_id) - Number(b.legacy_id);
  });

  const yearCounters = new Map();
  const insertCols = [
    "request_no",
    "legacy_source",
    "legacy_id",
    "employee_no",
    "request_date",
    "request_type",
    "oa_number",
    "no_attendance_type",
    "start_time",
    "end_time",
    "reason",
    "rejection_reason",
    "status",
    "created_by",
    "approved_by",
    "approved_at",
    "rejected_by",
    "rejected_at",
    "created_at",
    "updated_at",
  ];

  const values = unified.map((row) => {
    const year = String(row.created_at ?? "").slice(0, 4) || "0000";
    const next = (yearCounters.get(year) ?? 0) + 1;
    yearCounters.set(year, next);
    const requestNo = requestNoFor(row.created_at, next);
    const payload = { ...row, request_no: requestNo };
    return `(${insertCols.map((name) => sqlString(payload[name])).join(", ")})`;
  });

  if (values.length) {
    const colSql = insertCols.map((name) => `\`${name}\``).join(", ");
    const chunkSize = 200;
    for (let i = 0; i < values.length; i += chunkSize) {
      await test.query(
        `INSERT INTO \`${TARGET_TABLE}\` (${colSql}) VALUES ${values.slice(i, i + chunkSize).join(",\n")}`,
      );
    }
  }

  const [counts] = await test.query(`
    SELECT
      COUNT(*) AS total,
      SUM(status = 'Pending') AS pending,
      SUM(status = 'Approved') AS approved,
      SUM(status = 'Rejected') AS rejected
    FROM \`${TARGET_TABLE}\`
  `);

  console.log(
    `Migrated ${TARGET_TABLE}: total=${counts[0].total} pending=${counts[0].pending} approved=${counts[0].approved} rejected=${counts[0].rejected}`,
  );

  return {
    source: {
      pending: pending.length,
      final: finalRows.length,
      history: history.length,
      total: pending.length + finalRows.length + history.length,
    },
    target: counts[0],
  };
}

/** Point attendance_daily.leave_request_id at the new unified ids (legacy final rows). */
async function remapDailyLeaveRequestIds(test) {
  const [result] = await test.query(`
    UPDATE attendance_daily ad
    INNER JOIN \`${TARGET_TABLE}\` lr
      ON lr.legacy_source = 'final'
     AND lr.legacy_id = ad.leave_request_id
    SET ad.leave_request_id = lr.id
    WHERE ad.leave_request_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM \`${TARGET_TABLE}\` existing
        WHERE existing.id = ad.leave_request_id
      )
  `);
  const affected = Number(result?.affectedRows ?? 0);
  console.log(`Remapped attendance_daily.leave_request_id rows: ${affected}`);
}

async function main() {
  const prodEnv = loadEnvFile(".env.production.local");
  const testEnv = loadEnvFile(".env.test.local");
  assertTestTarget(testEnv);

  console.log(`Source: ${prodEnv.DB_NAME}@${prodEnv.DB_HOST}`);
  console.log(`Target: ${testEnv.DB_NAME}@${testEnv.DB_HOST}`);

  const prod = await mysql.createConnection(dbConfig(prodEnv));
  const test = await mysql.createConnection(dbConfig(testEnv));

  try {
    for (const table of SOURCE_TABLES) {
      await copyTable(prod, test, table, prodEnv.DB_NAME);
    }
    await ensureTargetTable(test);
    const result = await migrateUnified(test);

    if (Number(result.target.total) !== result.source.total) {
      throw new Error(
        `Row mismatch: source total ${result.source.total} vs target ${result.target.total}`,
      );
    }

    await remapDailyLeaveRequestIds(test);

    const [samples] = await test.query(`
      SELECT request_no, legacy_source, legacy_id, status, employee_no, request_type, request_date
      FROM \`${TARGET_TABLE}\`
      ORDER BY id
      LIMIT 8
    `);
    console.log("Sample rows:");
    for (const row of samples) {
      console.log(
        `  ${row.request_no} ${row.status} ${row.legacy_source}#${row.legacy_id} ${row.employee_no} ${row.request_type} ${row.request_date}`,
      );
    }
    console.log("Done.");
  } finally {
    await prod.end();
    await test.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
