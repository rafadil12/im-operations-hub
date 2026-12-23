/**
 * Production-safe leave unification backfill.
 *
 * Reads the 3 legacy leave tables in the target DB:
 *   - attendance_leave_pending
 *   - attendance_leave_requests
 *   - attendance_leave_history
 * and populates `attendance_leave_permissions_request`, then remaps
 * `attendance_daily.leave_request_id` from legacy `attendance_leave_requests.id`
 * to the new unified id.
 *
 * Refuses to run if `attendance_leave_permissions_request` already contains rows.
 *
 * Usage:
 *   node --env-file=.env.production.local db/backfill-leave-unified.mjs          # dry-run
 *   node --env-file=.env.production.local db/backfill-leave-unified.mjs --apply  # execute
 */
import mysql from "mysql2/promise";

const TARGET_TABLE = "attendance_leave_permissions_request";
const APPLY = process.argv.includes("--apply");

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

async function tableExists(conn, dbName, tableName) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? LIMIT 1`,
    [dbName, tableName],
  );
  return rows.length > 0;
}

async function main() {
  const dbName = process.env.DB_NAME;
  if (!dbName) {
    throw new Error("DB_NAME is not set. Pass --env-file=.env.production.local");
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: dbName,
    dateStrings: true,
  });

  try {
    console.log(`Target: ${dbName}@${process.env.DB_HOST} (${APPLY ? "APPLY" : "DRY-RUN"})`);

    if (!(await tableExists(conn, dbName, TARGET_TABLE))) {
      throw new Error(`Table ${TARGET_TABLE} does not exist. Run db/run-migrations.mjs first.`);
    }

    const [[existingRow]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${TARGET_TABLE}\``);
    const existingCount = Number(existingRow.cnt ?? 0);

    const [pending] = (await tableExists(conn, dbName, "attendance_leave_pending"))
      ? await conn.query(`SELECT * FROM attendance_leave_pending`)
      : [[]];
    const [finalRows] = (await tableExists(conn, dbName, "attendance_leave_requests"))
      ? await conn.query(`SELECT * FROM attendance_leave_requests`)
      : [[]];
    const [history] = (await tableExists(conn, dbName, "attendance_leave_history"))
      ? await conn.query(`SELECT * FROM attendance_leave_history`)
      : [[]];

    const sourceTotal = pending.length + finalRows.length + history.length;
    console.log(
      `Source rows: pending=${pending.length}, final=${finalRows.length}, history=${history.length}, total=${sourceTotal}`,
    );
    console.log(`Existing rows in ${TARGET_TABLE}: ${existingCount}`);

    if (existingCount > 0) {
      throw new Error(
        `Refusing to backfill: ${TARGET_TABLE} already has ${existingCount} rows.`,
      );
    }

    const [[dailyRow]] = await conn.query(
      `SELECT COUNT(*) AS cnt FROM attendance_daily WHERE leave_request_id IS NOT NULL`,
    );
    console.log(`attendance_daily rows with leave_request_id: ${dailyRow.cnt}`);

    if (!APPLY) {
      console.log("Dry-run complete. Re-run with --apply to execute.");
      return;
    }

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

    await conn.beginTransaction();
    try {
      if (values.length) {
        const colSql = insertCols.map((name) => `\`${name}\``).join(", ");
        const chunkSize = 200;
        for (let i = 0; i < values.length; i += chunkSize) {
          await conn.query(
            `INSERT INTO \`${TARGET_TABLE}\` (${colSql}) VALUES ${values.slice(i, i + chunkSize).join(",\n")}`,
          );
        }
      }

      const [[counts]] = await conn.query(`
        SELECT
          COUNT(*) AS total,
          SUM(status = 'Pending') AS pending,
          SUM(status = 'Approved') AS approved,
          SUM(status = 'Rejected') AS rejected
        FROM \`${TARGET_TABLE}\`
      `);

      if (Number(counts.total) !== sourceTotal) {
        throw new Error(`Row mismatch: source=${sourceTotal}, target=${counts.total}`);
      }

      const [remapResult] = await conn.query(`
        UPDATE attendance_daily ad
        INNER JOIN \`${TARGET_TABLE}\` lr
          ON lr.legacy_source = 'final'
         AND lr.legacy_id = ad.leave_request_id
        SET ad.leave_request_id = lr.id
        WHERE ad.leave_request_id IS NOT NULL
      `);

      await conn.commit();
      console.log(
        `Backfilled ${TARGET_TABLE}: total=${counts.total}, pending=${counts.pending}, approved=${counts.approved}, rejected=${counts.rejected}`,
      );
      console.log(`Remapped attendance_daily.leave_request_id rows: ${remapResult.affectedRows}`);
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
