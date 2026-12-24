-- 061: Calendar self-service override (OFF/1/4) + calendar self & current-month generate permissions.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.calendar.self', 'Fill own shift calendar (OFF, 1, or 4)'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.calendar.self'
);

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.generate.current', 'Generate current month schedule from tomorrow onward'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.generate.current'
);

-- Every role that can read shifts gets calendar self-service.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_new.id
FROM `access_role_permissions` rp
JOIN `access_permissions` p_old
  ON p_old.id = rp.permission_id
 AND p_old.code = 'organization.shift.read'
JOIN `access_permissions` p_new
  ON p_new.code = 'organization.shift.calendar.self'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_role_permissions` x
  WHERE x.role_id = rp.role_id AND x.permission_id = p_new.id
);

-- Current-month generate is granted to admin and superadmin by default.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
JOIN `access_permissions` p
  ON p.code = 'organization.shift.generate.current'
WHERE r.name IN ('admin', 'superadmin')
  AND NOT EXISTS (
    SELECT 1 FROM `access_role_permissions` rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
