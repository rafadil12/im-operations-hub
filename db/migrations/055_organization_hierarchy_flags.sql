-- Position levels, employee visibility/schedule flags, and position manage permission.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs
-- Column ALTERs are guarded in db/run-migrations.mjs.

-- Seed levels for known positions (runner also applies level/is_active columns).
UPDATE `positions`
SET `level` = 1
WHERE `name_en` = 'General Manager' AND `division_id` IS NULL;

UPDATE `positions`
SET `level` = 2
WHERE `name_en` = 'Supervisor' AND `division_id` IS NULL;

UPDATE `positions`
SET `level` = 3
WHERE `name_en` LIKE '% Staff';

UPDATE `positions`
SET `level` = 4
WHERE `name_en` LIKE '% Technician';

UPDATE `positions`
SET `level` = 99
WHERE `level` IS NULL OR `level` = 0;

-- Hide GM from employee directory by default (replaces hardcoded employee_no filter).
UPDATE `employee_organization` eo
INNER JOIN `users` u ON u.id = eo.user_id
SET eo.`show_in_directory` = 0
WHERE u.employee_no = '620000125';

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.position.manage', 'Manage organization positions'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.position.manage'
);

-- Roles that can update employees also manage positions.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_new.id
FROM `access_role_permissions` rp
JOIN `access_permissions` p_old
  ON p_old.id = rp.permission_id
 AND p_old.code = 'organization.employee.update'
JOIN `access_permissions` p_new
  ON p_new.code = 'organization.position.manage'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_role_permissions` x
  WHERE x.role_id = rp.role_id AND x.permission_id = p_new.id
);

-- Admin / superadmin get every permission (covers the new code).
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
CROSS JOIN `access_permissions` p
WHERE r.name IN ('admin', 'superadmin')
  AND NOT EXISTS (
    SELECT 1 FROM `access_role_permissions` rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
