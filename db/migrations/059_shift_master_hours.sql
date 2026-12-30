-- 059: Add configurable hours, breaks, OT start, and effective dates to shift_masters

ALTER TABLE shift_masters
  ADD COLUMN IF NOT EXISTS paid_hours DECIMAL(5,2) NOT NULL DEFAULT 8.00 AFTER end_time,
  ADD COLUMN IF NOT EXISTS break_minutes INT NOT NULL DEFAULT 0 AFTER paid_hours,
  ADD COLUMN IF NOT EXISTS ot_start_time TIME NULL AFTER break_minutes,
  ADD COLUMN IF NOT EXISTS effective_from DATE NULL AFTER shift_category,
  ADD COLUMN IF NOT EXISTS disabled_from DATE NULL AFTER is_active;

UPDATE shift_masters
SET paid_hours = 10.50, break_minutes = 90, ot_start_time = '20:00:00'
WHERE shift_code = 'D/S';

UPDATE shift_masters
SET paid_hours = 10.50, break_minutes = 90, ot_start_time = '08:00:00'
WHERE shift_code = 'N/S';

UPDATE shift_masters
SET paid_hours = 8.00, break_minutes = 60, ot_start_time = '17:45:00'
WHERE shift_code = '1';

UPDATE shift_masters
SET paid_hours = 4.00, break_minutes = 0, ot_start_time = '13:00:00'
WHERE shift_code = '4';

INSERT INTO shift_masters (
  shift_code,
  shift_name_en,
  shift_name_cn,
  start_time,
  end_time,
  paid_hours,
  break_minutes,
  ot_start_time,
  shift_category,
  effective_from,
  is_active
)
SELECT
  '4S',
  'Half Day (Saturday)',
  '周六半天班',
  '08:00:00',
  '11:30:00',
  3.50,
  0,
  '13:00:00',
  'REGULAR',
  '2027-01-01',
  1
WHERE NOT EXISTS (
  SELECT 1 FROM shift_masters WHERE shift_code = '4S'
);
