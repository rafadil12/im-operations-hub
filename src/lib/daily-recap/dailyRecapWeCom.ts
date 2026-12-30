import { createHash } from "node:crypto";

import { loadDailyRecap } from "./loadDailyRecap";
import { renderDailyRecapImage } from "./renderDailyRecapImage";
import type { DailyRecapData, DailyRecapMode } from "./types";

const WECOM_TIMEOUT_MS = 10_000;
const WECOM_MAX_ATTEMPTS = 3;

function isTransientWeComError(errcode: number | undefined, status: number): boolean {
  return status >= 500 || status === 429 || errcode === -1 || errcode === 45009;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function dailyRecapWebhookUrl(mode: DailyRecapMode = "daily"): string | null {
  if (mode === "monthly") {
    const monthlyUrl = process.env.WECOM_MONTHLY_RECAP?.trim();
    if (monthlyUrl) return monthlyUrl;
  }
  const url =
    process.env.ECOM_DAILY_RECAP?.trim() ||
    process.env.WECOM_DAILY_RECAP?.trim() ||
    "";
  return url || null;
}

/**
 * Base URL for the clickable "Open Dashboard / 前往查看" WeCom card.
 * Checks DAILY_RECAP_DASHBOARD_URL first, then NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_APP_URL.
 */
export function dailyRecapDashboardUrl(): string | null {
  const raw =
    process.env.DAILY_RECAP_DASHBOARD_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/\/+$/, "");
}

async function postWeComWebhook(webhookUrl: string, payload: unknown): Promise<void> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= WECOM_MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WECOM_TIMEOUT_MS);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        lastError = new Error(`WeCom HTTP error: ${response.status}`);
        if (attempt < WECOM_MAX_ATTEMPTS && isTransientWeComError(undefined, response.status)) {
          await delay(attempt * 1_500);
          continue;
        }
        throw lastError;
      }

      const result = (await response.json()) as { errcode?: number; errmsg?: string };
      if (result.errcode !== 0) {
        lastError = new Error(`WeCom error: ${result.errmsg ?? result.errcode}`);
        if (attempt < WECOM_MAX_ATTEMPTS && isTransientWeComError(result.errcode, response.status)) {
          await delay(attempt * 1_500);
          continue;
        }
        throw lastError;
      }

      return;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const isAbortOrNetwork =
        lastError.name === "AbortError" || lastError.message.includes("fetch failed");
      if (attempt < WECOM_MAX_ATTEMPTS && isAbortOrNetwork) {
        await delay(attempt * 1_500);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("WeCom request failed.");
}

export async function sendDailyRecapWeComImage(
  image: Buffer,
  webhookUrl = dailyRecapWebhookUrl()
): Promise<void> {
  if (!webhookUrl) {
    throw new Error("ECOM_DAILY_RECAP (or WECOM_DAILY_RECAP) is not configured.");
  }

  await postWeComWebhook(webhookUrl, {
    msgtype: "image",
    image: {
      base64: image.toString("base64"),
      md5: createHash("md5").update(image).digest("hex"),
    },
  });
}

/**
 * Send a single clean, 1-line clickable link directly beneath the recap image.
 */
export async function sendDailyRecapDashboardLinkCard(
  _data: Pick<DailyRecapData, "recapDate" | "sentDate" | "alerts">,
  dashboardUrl = dailyRecapDashboardUrl(),
  webhookUrl = dailyRecapWebhookUrl()
): Promise<boolean> {
  if (!dashboardUrl) return false;
  if (!webhookUrl) {
    throw new Error("ECOM_DAILY_RECAP (or WECOM_DAILY_RECAP) is not configured.");
  }

  await postWeComWebhook(webhookUrl, {
    msgtype: "markdown",
    markdown: {
      content: `[Open Dashboard · 前往查看 ›](${dashboardUrl})`,
    },
  });

  return true;
}

export async function sendDailyRecap(options?: {
  mode?: DailyRecapMode;
  recapDate?: string;
  month?: string;
  now?: Date;
}): Promise<{
  mode: DailyRecapMode;
  recapDate: string;
  monthLabel: string;
  sentDate: string;
  alertsCount: number;
  imageBytes: number;
  dashboardLinkSent: boolean;
}> {
  const data = await loadDailyRecap(options);
  const webhookUrl = dailyRecapWebhookUrl(data.mode);
  const image = await renderDailyRecapImage(data);
  await sendDailyRecapWeComImage(image, webhookUrl);
  const dashboardLinkSent = await sendDailyRecapDashboardLinkCard(data, undefined, webhookUrl);

  return {
    mode: data.mode,
    recapDate: data.recapDate,
    monthLabel: data.monthLabel,
    sentDate: data.sentDate,
    alertsCount: data.alerts.length,
    imageBytes: image.byteLength,
    dashboardLinkSent,
  };
}
