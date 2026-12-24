import { describe, expect, it } from "vitest";
import {
  formatDashboardRangeLabel,
  getDashboardPresetRange,
  getDefaultDashboardRange,
  getPreviousOperationalWeek,
  toDateInput,
} from "./dateRange";

describe("dashboard date range presets", () => {
  // Wednesday, Dec 23, 2026
  const wed = new Date(2026, 11, 23);

  it("computes operational week (Sat–Fri) for this-period and prev-period", () => {
    expect(getDashboardPresetRange("this-period", wed)).toEqual({
      start: "2026-12-19",
      end: "2026-12-25",
    });

    expect(getDashboardPresetRange("prev-period", wed)).toEqual({
      start: "2026-12-12",
      end: "2026-12-18",
    });

    const prev = getPreviousOperationalWeek(wed);
    expect(toDateInput(prev.start)).toBe("2026-12-12");
    expect(toDateInput(prev.end)).toBe("2026-12-18");
  });

  it("keeps Saturday as day 1 and Friday as day 7 of the operational week", () => {
    const sat = new Date(2026, 11, 19);
    const fri = new Date(2026, 11, 25);

    expect(getDashboardPresetRange("this-period", sat)).toEqual({
      start: "2026-12-19",
      end: "2026-12-25",
    });
    expect(getDashboardPresetRange("this-period", fri)).toEqual({
      start: "2026-12-19",
      end: "2026-12-25",
    });
  });

  it("computes today, last-7, last-14, and last-30 inclusive presets", () => {
    expect(getDashboardPresetRange("today", wed)).toEqual({
      start: "2026-12-23",
      end: "2026-12-23",
    });
    expect(getDashboardPresetRange("last-7", wed)).toEqual({
      start: "2026-12-17",
      end: "2026-12-23",
    });
    expect(getDashboardPresetRange("last-14", wed)).toEqual({
      start: "2026-12-10",
      end: "2026-12-23",
    });
    expect(getDashboardPresetRange("last-30", wed)).toEqual({
      start: "2026-11-24",
      end: "2026-12-23",
    });
  });

  it("defaults dashboard range to this-period", () => {
    expect(getDefaultDashboardRange(wed)).toEqual({
      start: "2026-12-19",
      end: "2026-12-25",
      preset: "this-period",
    });
  });
});

describe("formatDashboardRangeLabel", () => {
  it("formats English ranges with and without year", () => {
    expect(formatDashboardRangeLabel("2026-11-30", "2026-12-30", "en")).toBe(
      "Nov 30 – Dec 30, 2026"
    );
    expect(
      formatDashboardRangeLabel("2026-11-30", "2026-12-30", "en", { includeYear: false })
    ).toBe("Nov 30 – Dec 30");
    expect(formatDashboardRangeLabel("2026-12-23", "2026-12-23", "en")).toBe("Dec 23, 2026");
    expect(formatDashboardRangeLabel("2025-12-27", "2026-01-02", "en")).toBe(
      "Dec 27, 2025 – Jan 2, 2026"
    );
  });

  it("formats Chinese ranges with and without year", () => {
    expect(formatDashboardRangeLabel("2026-12-19", "2026-12-25", "cn")).toBe(
      "2026年12月19日 – 12月25日"
    );
    expect(
      formatDashboardRangeLabel("2026-12-19", "2026-12-25", "cn", { includeYear: false })
    ).toBe("12月19日 – 12月25日");
    expect(formatDashboardRangeLabel("2026-12-23", "2026-12-23", "cn")).toBe("2026年12月23日");
    expect(formatDashboardRangeLabel("2025-12-27", "2026-01-02", "cn")).toBe(
      "2025年12月27日 – 2026年1月2日"
    );
  });
});
