-- Unified leave / permission request table (test migration target).
-- Replaces the pending / final / history split with one status column.
-- Prefer running: node db/migrate-leave-unified-test.mjs on the test DB first.

CREATE TABLE IF NOT EXISTS `attendance_leave_permissions_request` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `request_no` VARCHAR(32) NOT NULL,
  `legacy_source` ENUM('pending','final','history') NULL,
  `legacy_id` BIGINT UNSIGNED NULL,
  `employee_no` VARCHAR(50) NOT NULL,
  `request_date` DATE NOT NULL,
  `request_type` ENUM('AL','MC','UPL','OT','ALPA','NO_ATTENDANCE') NOT NULL,
  `oa_number` VARCHAR(100) NULL,
  `no_attendance_type` ENUM('NO_CHECK_IN','NO_CHECK_OUT','NO_CHECK_IN_OUT') NULL,
  `start_time` TIME NULL,
  `end_time` TIME NULL,
  `reason` TEXT NOT NULL,
  `rejection_reason` TEXT NULL,
  `status` ENUM('Pending','Approved','Rejected') NOT NULL,
  `created_by` VARCHAR(50) NULL,
  `approved_by` VARCHAR(50) NULL,
  `approved_at` DATETIME NULL,
  `rejected_by` VARCHAR(50) NULL,
  `rejected_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_leave_permissions_request_no` (`request_no`),
  UNIQUE KEY `uk_leave_permissions_legacy` (`legacy_source`, `legacy_id`),
  KEY `idx_leave_permissions_employee_date` (`employee_no`, `request_date`),
  KEY `idx_leave_permissions_status` (`status`),
  KEY `idx_leave_permissions_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
