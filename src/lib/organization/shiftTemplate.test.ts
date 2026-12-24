import { describe, expect, it } from "vitest";
import {
  fixedDayValue,
  isFixedTemplateCode,
  usesNewFixedRules,
  type FixedTemplate,
} from "./shiftTemplate";

describe("usesNewFixedRules", () => {
  it("applies only from 2027, so December 2026 keeps the old rules", () => {
    expect(usesNewFixedRules(2026)).toBe(false);
    expect(usesNewFixedRules(2027)).toBe(true);
  });
});

describe("fixedDayValue", () => {
  const weekdayTemplate: FixedTemplate = { 1: "D", 2: "D", 3: "D", 4: "D", 5: "D", 6: "4" };

  it("Sunday is OFF when the template has no Sunday row", () => {
    expect(fixedDayValue(0, weekdayTemplate, "D")).toBe("OFF");
  });

  it("a template Sunday shift wins over the Sunday OFF default", () => {
    expect(fixedDayValue(0, { 0: "N" }, "OFF")).toBe("N");
  });

  it("weekday rows from the template are used", () => {
    expect(fixedDayValue(1, weekdayTemplate, "N")).toBe("D");
    expect(fixedDayValue(6, weekdayTemplate, "D")).toBe("4");
  });

  it("a blank weekday keeps the generated value", () => {
    expect(fixedDayValue(3, {}, "1")).toBe("1");
  });

  it("a blank Monday to Saturday falls back to the generated value, not OFF", () => {
    expect(fixedDayValue(2, { 1: "D" }, "N")).toBe("N");
  });

  it("an explicit OFF in the template is kept", () => {
    expect(fixedDayValue(5, { 5: "OFF" }, "D")).toBe("OFF");
  });
});

describe("isFixedTemplateCode", () => {
  it("accepts only the template codes", () => {
    expect(isFixedTemplateCode("D")).toBe(true);
    expect(isFixedTemplateCode("OFF")).toBe(true);
    expect(isFixedTemplateCode("D/S")).toBe(false);
    expect(isFixedTemplateCode("")).toBe(false);
  });
});
