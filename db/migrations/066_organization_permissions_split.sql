-- 066: Split Organization permissions (export, reminder, sync, leave) and
-- retire the legacy attendance.manage and employee.* codes.
-- Older migrations (029, 043, 061) re-seed legacy grants on every run, so the
-- initial role mapping only happens the first time this file is applied.

SET @org_perm_first_run := (
  SELECT COUNT(*) = 0 FROM `access_permissions` WHERE `code` = 'organization.leave.read'
);

START TRANSACTION;

INSERT INTO `access_permissions` (`code`, `description`)
SELECT seed.code, seed.description
FROM (
  SELECT 'organization.shift.export' AS code, 'Export the monthly shift schedule to Excel' AS description
  UNION ALL SELECT 'organization.shift.reminder.send', 'Preview and send the WeCom calendar reminder'
  UNION ALL SELECT 'organization.attendance.sync', 'Recalculate daily attendance for a month'
  UNION ALL SELECT 'organization.leave.read', 'View leave requests in scope and approve them as the assigned approver'
  UNION ALL SELECT 'organization.leave.submit', 'Submit leave requests and edit own pending requests'
  UNION ALL SELECT 'organization.leave.manage', 'View, submit and edit leave requests for everyone and fill in OA numbers'
) seed
WHERE NOT EXISTS (SELECT 1 FROM `access_permissions` p WHERE p.code = seed.code);

UPDATE `access_permissions`
SET `description` = CASE `code`
  WHEN 'organization.overview.view' THEN 'View the organization summary for the whole team'
  WHEN 'organization.shift.read' THEN 'View shift schedules, rotation and holidays'
  WHEN 'organization.shift.manage' THEN 'Manage shift types (add, edit, enable or disable)'
  WHEN 'organization.shift.calendar.self' THEN 'Fill own shift calendar for future months'
  WHEN 'organization.shift.schedule.edit_current' THEN 'Edit the current month schedule from tomorrow onward'
  WHEN 'organization.shift.holiday.manage' THEN 'Manage national holidays (add, edit, remove or import)'
  WHEN 'organization.attendance.read' THEN 'View daily attendance'
  WHEN 'admin.accounts.manage' THEN 'Manage login accounts and employee data'
  ELSE `description`
END
WHERE `code` LIKE 'organization.%' OR `code` = 'admin.accounts.manage';

-- Carry existing access over to the split permissions.
INSERT IGNORE INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_new.id
FROM (
  SELECT 'organization.shift.read' AS old_code, 'organization.shift.export' AS new_code
  UNION ALL SELECT 'organization.shift.schedule.edit_current', 'organization.shift.reminder.send'
  UNION ALL SELECT 'organization.attendance.read', 'organization.leave.read'
  UNION ALL SELECT 'organization.attendance.manage', 'organization.leave.submit'
) map
JOIN `access_permissions` p_old ON p_old.code = map.old_code
JOIN `access_permissions` p_new ON p_new.code = map.new_code
JOIN `access_role_permissions` rp ON rp.permission_id = p_old.id
JOIN `access_roles` r ON r.id = rp.role_id
WHERE @org_perm_first_run = 1 AND r.name <> 'guest';

INSERT IGNORE INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
CROSS JOIN `access_permissions` p
WHERE @org_perm_first_run = 1
  AND r.name IN ('admin', 'superadmin')
  AND p.code IN (
    'organization.shift.export',
    'organization.shift.reminder.send',
    'organization.attendance.sync',
    'organization.leave.read',
    'organization.leave.submit',
    'organization.leave.manage'
  );

-- Guest keeps only the public Organization views.
DELETE rp FROM `access_role_permissions` rp
JOIN `access_roles` r ON r.id = rp.role_id
JOIN `access_permissions` p ON p.id = rp.permission_id
WHERE r.name = 'guest'
  AND p.code LIKE 'organization.%'
  AND p.code NOT IN (
    'organization.overview.view',
    'organization.shift.read',
    'organization.attendance.read'
  );

-- Fill in required permissions for existing grants.
INSERT IGNORE INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_req.id
FROM (
  SELECT 'organization.shift.generate.current' AS code, 'organization.shift.generate' AS req_code
  UNION ALL SELECT 'organization.leave.manage', 'organization.leave.submit'
) dep
JOIN `access_permissions` p ON p.code = dep.code
JOIN `access_permissions` p_req ON p_req.code = dep.req_code
JOIN `access_role_permissions` rp ON rp.permission_id = p.id
WHERE @org_perm_first_run = 1;

INSERT IGNORE INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_req.id
FROM `access_role_permissions` rp
JOIN `access_permissions` p ON p.id = rp.permission_id
JOIN `access_permissions` p_req ON p_req.code = CASE
  WHEN p.code LIKE 'organization.shift.%' THEN 'organization.shift.read'
  WHEN p.code = 'organization.attendance.sync' THEN 'organization.attendance.read'
  WHEN p.code LIKE 'organization.leave.%' THEN 'organization.leave.read'
END
WHERE @org_perm_first_run = 1;

DELETE rp FROM `access_role_permissions` rp
JOIN `access_permissions` p ON p.id = rp.permission_id
WHERE p.code IN (
  'organization.attendance.manage',
  'organization.employee.read',
  'organization.employee.create',
  'organization.employee.update',
  'organization.employee.delete'
);

DELETE FROM `access_permissions`
WHERE `code` IN (
  'organization.attendance.manage',
  'organization.employee.read',
  'organization.employee.create',
  'organization.employee.update',
  'organization.employee.delete'
);

COMMIT;
