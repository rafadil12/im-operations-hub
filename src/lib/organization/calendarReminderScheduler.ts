import { attendanceClock } from "@/lib/organization/attendanceWeComScheduler";
import {
  shouldSendCalendarReminder,
  type ReminderClock,
} from "@/lib/organization/calendarReminder";
import {
  buildReminderForTarget,
  loadMissingCalendarEmployees,
  nextMonthTarget,
  postCalendarReminder,
  reminderWebhookUrl,
} from "@/lib/organization/calendarReminderService";

/**
 * Automatic shift-calendar reminder (WeCom) on the 25th and 28th at 09:00,
 * Asia/Jakarta (ATTENDANCE_TIME_ZONE). Runs inside the app server, like the
 * attendance roster scheduler. Disable with CALENDAR_REMINDER_AUTO_SEND=0.
 */

declare global {
  var __calendarReminderSchedulerStarted: boolean | undefined;
  var __calendarReminderLastSentDate: string | undefined;
}

const CHECK_INTERVAL_MS = 30_000;

function scheduleNextCheck(task: () => void) {
  const timer = setTimeout(task, CHECK_INTERVAL_MS);
  timer.unref?.();
}

async function checkAndSend() {
  try {
    const clock = attendanceClock();
    const reminderClock: ReminderClock = {
      date: clock.date,
      day: Number(clock.date.slice(8, 10)),
      hour: clock.hour,
      minute: clock.minute,
    };

    if (!shouldSendCalendarReminder(reminderClock, globalThis.__calendarReminderLastSentDate)) {
      return;
    }

    // Mark the day before sending so a failing webhook is not retried every 30 seconds.
    globalThis.__calendarReminderLastSentDate = clock.date;

    const webhookUrl = reminderWebhookUrl();
    if (!webhookUrl) return;

    const target = nextMonthTarget();
    const missing = await loadMissingCalendarEmployees(target.start);
    const message = buildReminderForTarget(target, missing);
    await postCalendarReminder(webhookUrl, message);

    console.info("Automatic calendar reminder sent", {
      date: clock.date,
      targetMonth: target.label,
      missing: missing.length,
    });
  } catch (error) {
    console.error("Automatic calendar reminder failed", error);
  } finally {
    scheduleNextCheck(() => void checkAndSend());
  }
}

export function startCalendarReminderScheduler() {
  if (process.env.CALENDAR_REMINDER_AUTO_SEND === "0") return;
  if (!reminderWebhookUrl()) {
    console.warn(
      "Calendar reminder scheduler is disabled because ATTENDANCE_WECOM_WEBHOOK_URL (or WECOM_WEBHOOK_URL) is missing.",
    );
    return;
  }
  if (globalThis.__calendarReminderSchedulerStarted) return;
  globalThis.__calendarReminderSchedulerStarted = true;

  const timer = setTimeout(() => void checkAndSend(), 1_000);
  timer.unref?.();
}
