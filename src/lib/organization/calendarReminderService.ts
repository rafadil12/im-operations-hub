import { query } from "@/lib/db";
import { buildCalendarReminderMessage } from "@/lib/organization/calendarReminder";

/**
 * Shared by the manual route (POST /calendar-reminder) and the automatic
 * in-app scheduler (calendarReminderScheduler.ts).
 */

export type MissingCalendarRow = {
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
};

export type CalendarReminderTarget = {
  year: number;
  month: number;
  label: string; // YYYY-MM
  start: string; // YYYY-MM-01
};

export function nextMonthTarget(now = new Date()): CalendarReminderTarget {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const year = next.getFullYear();
  const month = next.getMonth() + 1;
  const label = `${year}-${String(month).padStart(2, "0")}`;
  return { year, month, label, start: `${label}-01` };
}

export function reminderWebhookUrl(): string | null {
  return process.env.ATTENDANCE_WECOM_WEBHOOK_URL || process.env.WECOM_WEBHOOK_URL || null;
}

/**
 * Active employees in the schedule who have no personal OFF/1/4 entry in the month.
 *
 * Fixed employees are excluded (they follow the Fixed template and do not fill
 * the calendar):
 * - shift_assignments.is_excluded = 1, or
 * - a row in shift_fixed_templates.
 */
export async function loadMissingCalendarEmployees(
  monthStart: string,
): Promise<MissingCalendarRow[]> {
  return query<MissingCalendarRow[]>(
    `
      SELECT u.employee_no, u.name_en, u.name_cn
      FROM employee_organization eo
      INNER JOIN users u ON u.id = eo.user_id
      WHERE eo.employment_status = 'Active'
        AND eo.include_in_schedule = 1
        AND NOT EXISTS (
          SELECT 1
          FROM personal_off_days pod
          WHERE pod.employee_organization_id = eo.id
            AND pod.off_date >= ?
            AND pod.off_date < DATE_ADD(?, INTERVAL 1 MONTH)
        )
        AND NOT EXISTS (
          SELECT 1
          FROM shift_assignments sa
          WHERE sa.employee_organization_id = eo.id
            AND sa.is_excluded = 1
        )
        AND NOT EXISTS (
          SELECT 1
          FROM shift_fixed_templates sft
          WHERE sft.employee_no = u.employee_no
        )
      ORDER BY u.name_en ASC, u.employee_no ASC
    `,
    [monthStart, monthStart],
  );
}

export function buildReminderForTarget(
  target: CalendarReminderTarget,
  missing: MissingCalendarRow[],
): string {
  const names = missing.map((row) => row.name_en || row.name_cn || row.employee_no);
  return buildCalendarReminderMessage(target.label, names);
}

/** Posts the markdown message to the WeCom group webhook. Throws on non-2xx. */
export async function postCalendarReminder(webhookUrl: string, message: string): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      msgtype: "markdown",
      markdown: { content: message },
    }),
  });

  if (!response.ok) {
    throw new Error(`WeCom webhook returned HTTP ${response.status}`);
  }
}
