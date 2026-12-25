-- 060: Weekly template for Fixed employees + generate / template permissions.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

CREATE TABLE IF NOT EXISTS `shift_fixed_templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employee_no` VARCHAR(50) NOT NULL,
  `weekday` TINYINT NOT NULL COMMENT '0=Sunday ... 6=Saturday (JS getDay)',
  `shift_code` VARCHAR(10) NOT NULL COMMENT 'D, N, 1, 4, or OFF',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_shift_fixed_templates_emp_weekday` (`employee_no`, `weekday`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.generate', 'Generate shift schedules (no subordinate requirement)'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.generate'
);

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.template.manage', 'Manage weekly shift templates for Fixed employees'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.template.manage'
);

-- Keep existing access: every role that can manage shifts gets both new permissions.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT DISTINCT rp.role_id, p_new.id
FROM `access_role_permissions` rp
JOIN `access_permissions` p_old
  ON p_old.id = rp.permission_id
 AND p_old.code = 'organization.shift.manage'
JOIN `access_permissions` p_new
  ON p_new.code IN ('organization.shift.generate', 'organization.shift.template.manage')
WHERE NOT EXISTS (
  SELECT 1 FROM `access_role_permissions` x
  WHERE x.role_id = rp.role_id AND x.permission_id = p_new.id
);
