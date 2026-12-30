import {
  dailyRecapClock,
  previousYearMonth,
  type DailyRecapClock,
} from "./helpers";
import { dailyRecapWebhookUrl, sendDailyRecap } from "./dailyRecapWeCom";

declare global {
  var __dailyRecapWeComSchedulerStarted: boolean | undefined;
  var __dailyRecapWeComLastSentDate: string | undefined;
  var __monthlyRecapWeComLastSentDate: string | undefined;
  var __dailyRecapWeComSending: boolean | undefined;
}

const CHECK_INTERVAL_MS = 30_000;

export function dailyRecapScheduleTime(): { hour: number; minute: number } {
  const rawHour = Number(process.env.DAILY_RECAP_WECOM_HOUR ?? "8");
  const rawMinute = Number(process.env.DAILY_RECAP_WECOM_MINUTE ?? "0");
  const hour = Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : 8;
  const minute =
    Number.isInteger(rawMinute) && rawMinute >= 0 && rawMinute <= 59 ? rawMinute : 0;
  return { hour, minute };
}

export function monthlyRecapScheduleTime(): { day: number; hour: number; minute: number } {
  const rawDay = Number(process.env.MONTHLY_RECAP_WECOM_DAY ?? "1");
  const rawHour = Number(process.env.MONTHLY_RECAP_WECOM_HOUR ?? "8");
  const rawMinute = Number(process.env.MONTHLY_RECAP_WECOM_MINUTE ?? "20");
  const day = Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 28 ? rawDay : 1;
  const hour = Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : 8;
  const minute =
    Number.isInteger(rawMinute) && rawMinute >= 0 && rawMinute <= 59 ? rawMinute : 20;
  return { day, hour, minute };
}

/** Daily Operations Report: runs every morning at 08:00 WIB (all days 1–31). */
export function shouldSendDailyRecap(
  clock: Pick<DailyRecapClock, "date" | "hour" | "minute">,
  lastSentDate?: string,
  schedule = dailyRecapScheduleTime()
): boolean {
  return (
    clock.hour === schedule.hour &&
    clock.minute === schedule.minute &&
    lastSentDate !== clock.date
  );
}

/** Monthly Operations Review: runs on the 1st of every month at 08:20 WIB (closes previous month). */
export function shouldSendMonthlyRecap(
  clock: Pick<DailyRecapClock, "date" | "hour" | "minute">,
  lastSentDate?: string,
  schedule = monthlyRecapScheduleTime()
): boolean {
  const dayOfMonth = Number(clock.date.slice(8, 10));
  return (
    dayOfMonth === schedule.day &&
    clock.hour === schedule.hour &&
    clock.minute === schedule.minute &&
    lastSentDate !== clock.date
  );
}

function scheduleNextCheck(task: () => void) {
  const timer = setTimeout(task, CHECK_INTERVAL_MS);
  timer.unref?.();
}

async function checkAndScheduleNext() {
  try {
    const clock = dailyRecapClock();
    if (globalThis.__dailyRecapWeComSending) return;

    const runDaily =
      shouldSendDailyRecap(clock, globalThis.__dailyRecapWeComLastSentDate) &&
      Boolean(dailyRecapWebhookUrl("daily"));

    const runMonthly =
      process.env.MONTHLY_RECAP_WECOM_AUTO_SEND !== "0" &&
      shouldSendMonthlyRecap(clock, globalThis.__monthlyRecapWeComLastSentDate) &&
      Boolean(dailyRecapWebhookUrl("monthly"));

    if (!runDaily && !runMonthly) return;

    globalThis.__dailyRecapWeComSending = true;
    try {
      if (runDaily) {
        const result = await sendDailyRecap({ mode: "daily" });
        globalThis.__dailyRecapWeComLastSentDate = clock.date;
        console.info("Automatic daily recap WeCom notification sent", {
          mode: result.mode,
          sentDate: clock.date,
          recapDate: result.recapDate,
          monthLabel: result.monthLabel,
          alertsCount: result.alertsCount,
          imageBytes: result.imageBytes,
          dashboardLinkSent: result.dashboardLinkSent,
        });
      }

      if (runMonthly) {
        const year = Number(clock.date.slice(0, 4));
        const month = Number(clock.date.slice(5, 7));
        const targetMonth = previousYearMonth(year, month).monthLabel;
        const result = await sendDailyRecap({ mode: "monthly", month: targetMonth });
        globalThis.__monthlyRecapWeComLastSentDate = clock.date;
        console.info("Automatic monthly recap WeCom notification sent", {
          mode: result.mode,
          sentDate: clock.date,
          recapDate: result.recapDate,
          monthLabel: result.monthLabel,
          alertsCount: result.alertsCount,
          imageBytes: result.imageBytes,
          dashboardLinkSent: result.dashboardLinkSent,
        });
      }
    } finally {
      globalThis.__dailyRecapWeComSending = false;
    }
  } catch (error) {
    console.error("Automatic recap WeCom notification failed", error);
  } finally {
    scheduleNextCheck(() => void checkAndScheduleNext());
  }
}

export function startDailyRecapScheduler() {
  if (process.env.DAILY_RECAP_WECOM_AUTO_SEND === "0") return;
  if (!dailyRecapWebhookUrl("daily") && !dailyRecapWebhookUrl("monthly")) {
    console.warn(
      "Daily/monthly recap WeCom scheduler is disabled because WECOM_DAILY_RECAP is missing."
    );
    return;
  }
  if (globalThis.__dailyRecapWeComSchedulerStarted) return;
  globalThis.__dailyRecapWeComSchedulerStarted = true;

  const daily = dailyRecapScheduleTime();
  const monthly = monthlyRecapScheduleTime();
  const pad = (n: number) => String(n).padStart(2, "0");
  console.info(
    `Daily/monthly recap WeCom scheduler enabled (daily ${pad(daily.hour)}:${pad(daily.minute)}, monthly day ${monthly.day} ${pad(monthly.hour)}:${pad(monthly.minute)}).`
  );

  const timer = setTimeout(() => void checkAndScheduleNext(), 1_000);
  timer.unref?.();
}
