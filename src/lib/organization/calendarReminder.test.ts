import { describe, expect, it } from "vitest";
import {
  buildCalendarReminderMessage,
  shouldSendCalendarReminder,
} from "./calendarReminder";

describe("shouldSendCalendarReminder", () => {
  it("triggers on the 25th and 28th at 09:00 once per day", () => {
    expect(
      shouldSendCalendarReminder({ date: "2026-12-25", day: 25, hour: 9, minute: 0 }),
    ).toBe(true);
    expect(
      shouldSendCalendarReminder({ date: "2026-12-28", day: 28, hour: 9, minute: 0 }),
    ).toBe(true);
  });

  it("does not trigger on other days or other minutes", () => {
    expect(
      shouldSendCalendarReminder({ date: "2026-12-24", day: 24, hour: 9, minute: 0 }),
    ).toBe(false);
    expect(
      shouldSendCalendarReminder({ date: "2026-12-25", day: 25, hour: 9, minute: 5 }),
    ).toBe(false);
  });

  it("does not trigger twice on the same date", () => {
    expect(
      shouldSendCalendarReminder(
        { date: "2026-12-25", day: 25, hour: 9, minute: 0 },
        "2026-12-25",
      ),
    ).toBe(false);
  });
});

describe("buildCalendarReminderMessage", () => {
  it("lists missing employees", () => {
    const message = buildCalendarReminderMessage("2027-01", ["Budi", "Siti"]);
    expect(message).toContain("2027-01");
    expect(message).toContain("1. Budi");
    expect(message).toContain("2. Siti");
  });

  it("reports complete when nobody is missing", () => {
    const message = buildCalendarReminderMessage("2027-01", []);
    expect(message).toContain("Semua karyawan aktif sudah mengisi");
  });
});
