-- 064: Last counted attendance date + fixed status reason on employee_organization.
-- attendance_end_date NULL = still counted. Set when an account is disabled or
-- excluded from schedule/attendance; rows after this date are removed.
-- Applied idempotently by: node --env-file=.env.local db/run-migrations.mjs

ALTER TABLE employee_organization
  ADD COLUMN attendance_end_date DATE NULL DEFAULT NULL,
  ADD COLUMN status_reason VARCHAR(32) NULL DEFAULT NULL;
