/**
 * National holidays (libur nasional) helpers.
 *
 * Source of truth: `public_holidays` (one row per date, managed in Shift portal).
 * Used by: generate (Fixed employees get OFF), Daily Attendance (x2 hours and red
 * indicator), and the shift calendar (holiday labels).
 */

export type PublicHolidayRow = {
  holiday_date: string;
  name_en: string | null;
  name_cn: string | null;
};

export type PublicHolidayMap = Map<string, { nameEn: string; nameCn: string }>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidHolidayDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function buildPublicHolidayMap(rows: PublicHolidayRow[]): PublicHolidayMap {
  const map: PublicHolidayMap = new Map();
  for (const row of rows) {
    const date = String(row.holiday_date).slice(0, 10);
    map.set(date, {
      nameEn: row.name_en ?? "",
      nameCn: row.name_cn ?? row.name_en ?? "",
    });
  }
  return map;
}

export function isPublicHoliday(map: PublicHolidayMap, dateKey: string): boolean {
  return map.has(dateKey);
}
