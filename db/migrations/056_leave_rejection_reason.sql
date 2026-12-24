-- Store the supervisor's rejection reason on leave history rows.
-- Idempotent ALTER guards also live in db/run-migrations.mjs.
-- Prefer: node --env-file=.env.local db/run-migrations.mjs

ALTER TABLE `attendance_leave_history`
  ADD COLUMN `rejection_reason` TEXT NULL AFTER `reason`;
