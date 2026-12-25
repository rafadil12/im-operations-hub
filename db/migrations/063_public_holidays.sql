-- 063: National holidays (libur nasional) + holiday management permission.
-- Idempotent. Prefer: node --env-file=.env.local db/run-migrations.mjs

CREATE TABLE IF NOT EXISTS `public_holidays` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `holiday_date` DATE NOT NULL,
  `name_en` VARCHAR(255) NOT NULL,
  `name_cn` VARCHAR(255) NULL DEFAULT NULL,
  `updated_by` INT NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_public_holidays_date` (`holiday_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `access_permissions` (`code`, `description`)
SELECT 'organization.shift.holiday.manage', 'Manage national holidays (add or remove) used by shift calendar and attendance'
WHERE NOT EXISTS (
  SELECT 1 FROM `access_permissions` WHERE `code` = 'organization.shift.holiday.manage'
);

-- Granted to admin and superadmin by default.
INSERT INTO `access_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `access_roles` r
JOIN `access_permissions` p
  ON p.code = 'organization.shift.holiday.manage'
WHERE r.name IN ('admin', 'superadmin')
  AND NOT EXISTS (
    SELECT 1 FROM `access_role_permissions` rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
