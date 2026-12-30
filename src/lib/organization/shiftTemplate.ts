/** Shift codes allowed in a weekly Fixed template. */
export const FIXED_TEMPLATE_CODES = ["D", "N", "1", "4", "OFF"] as const;
export type FixedTemplateCode = (typeof FIXED_TEMPLATE_CODES)[number];

/** Weekday uses JS getDay(): 0 = Sunday ... 6 = Saturday. */
export type FixedTemplate = Partial<Record<number, string>>;

/** Fixed template and Sunday-OFF rules apply from this year. December and earlier keep the old rules. */
export const NEW_FIXED_RULES_FROM_YEAR = 2027;

export function usesNewFixedRules(year: number): boolean {
  return year >= NEW_FIXED_RULES_FROM_YEAR;
}

export function isFixedTemplateCode(value: unknown): value is FixedTemplateCode {
  return typeof value === "string" && (FIXED_TEMPLATE_CODES as readonly string[]).includes(value);
}

/**
 * Value for one day of a Fixed employee.
 * - A template row for the weekday wins (including a Sunday shift).
 * - Otherwise Sunday is OFF.
 * - Otherwise the generated value is kept.
 */
export function fixedDayValue(weekday: number, template: FixedTemplate, generated: string): string {
  const configured = template[weekday];
  if (configured) return configured;
  if (weekday === 0) return "OFF";
  return generated;
}
