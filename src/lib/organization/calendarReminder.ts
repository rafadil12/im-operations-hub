export type ReminderClock = {
  date: string; // YYYY-MM-DD
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
};

export const CALENDAR_REMINDER_DAYS = [25, 28] as const;

export function shouldSendCalendarReminder(
  clock: ReminderClock,
  lastSentDate?: string,
  targetHour = 9,
  targetMinute = 0,
): boolean {
  if (!(CALENDAR_REMINDER_DAYS as readonly number[]).includes(clock.day)) return false;
  if (clock.hour !== targetHour || clock.minute !== targetMinute) return false;
  return lastSentDate !== clock.date;
}

export function buildCalendarReminderMessage(
  targetMonthLabel: string,
  missingNames: string[],
): string {
  if (missingNames.length === 0) {
    return `✅ **Shift Calendar (${targetMonthLabel})**\nSemua karyawan aktif sudah mengisi calendar bulan depan.`;
  }

  const lines = missingNames.map((name, index) => `${index + 1}. ${name}`);
  return [
    `📅 **Pengingat Shift Calendar (${targetMonthLabel})**`,
    `Karyawan berikut belum mengisi calendar (OFF/1/4) untuk bulan **${targetMonthLabel}** (${missingNames.length} orang):`,
    ...lines,
    "",
    "Buka Organization > Shift > Schedule > Calendar, lalu Plan my shifts sebelum akhir bulan agar jadwal sesuai rencana.",
  ].join("\n");
}
