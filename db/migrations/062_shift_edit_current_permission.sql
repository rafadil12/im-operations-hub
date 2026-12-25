-- 062: Permission to edit current-month schedule via admin matrix portal.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.schedule.edit_current', 'Edit current month schedule (tomorrow onward) for active employees'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.schedule.edit_current'
);

-- Granted to admin and superadmin by default.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
JOIN `access_permissions` p
  ON p.code = 'organization.shift.schedule.edit_current'
WHERE r.name IN ('admin', 'superadmin')
  AND NOT EXISTS (
    SELECT 1 FROM `access_role_permissions` rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
