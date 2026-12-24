-- Separate rotation pairs and shift assignments from organization.shift.manage.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.rotation.manage', 'Manage shift rotation pairs and employee shift assignments'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.rotation.manage'
);

-- Full-access roles only; other roles get it through the Roles page.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
JOIN `access_permissions` p
  ON p.code = 'organization.shift.rotation.manage'
WHERE r.name IN ('admin', 'superadmin')
  AND NOT EXISTS (
    SELECT 1 FROM `access_role_permissions` rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
