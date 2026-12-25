-- 065: Align shift_fixed_templates collation with users/shift_schedules (utf8mb4_general_ci)
-- so employee_no joins/subqueries never fail with ER_CANT_AGGREGATE_2COLLATIONS.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

ALTER TABLE `shift_fixed_templates`
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
