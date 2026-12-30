-- 062: Permission to edit current-month schedule via admin matrix portal.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.schedule.edit_current', 'Edit current month schedule, other employees'' calendars, and send WeCom calendar reminders'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.schedule.edit_current'
);

UPDATE `access_permissions`
SET `description` = 'Edit current month schedule, other employees'' calendars, and send WeCom calendar reminders'
WHERE `code` = 'organization.shift.schedule.edit_current';

UPDATE `access_permissions`
SET `description` = 'Manage Shift Master (add, edit, enable or disable shifts)'
WHERE `code` = 'organization.shift.manage';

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
