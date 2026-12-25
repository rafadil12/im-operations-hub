import { execute, query } from "@/lib/db";

/**
 * Removes schedule and attendance data after the employee's last counted date.
 * Rows on or before `endDate` (real history) are kept.
 */
export async function purgeAfterAttendanceEnd(userId: number, endDate: string): Promise<void> {
  const rows = await query<{ employee_organization_id: number; employee_no: string | null }[]>(
    `
      SELECT eo.id AS employee_organization_id, u.employee_no
      FROM employee_organization eo
      INNER JOIN users u ON u.id = eo.user_id
      WHERE eo.user_id = ?
      LIMIT 1
    `,
    [userId],
  );
  const row = rows[0];
  if (!row) return;

  if (row.employee_no) {
    await execute(
      `DELETE FROM attendance_daily WHERE employee_no = ? AND attendance_date > ?`,
      [row.employee_no, endDate],
    );
    await execute(
      `DELETE FROM shift_schedules WHERE employee_no = ? AND schedule_date > ?`,
      [row.employee_no, endDate],
    );
  }
  await execute(
    `DELETE FROM personal_off_days WHERE employee_organization_id = ? AND off_date > ?`,
    [row.employee_organization_id, endDate],
  );
}
