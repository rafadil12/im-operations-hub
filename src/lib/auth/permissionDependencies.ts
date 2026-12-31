import { PERMISSIONS } from "./access";

const SHIFT_ACTIONS = [
  PERMISSIONS.organizationShiftExport,
  PERMISSIONS.organizationShiftGenerate,
  PERMISSIONS.organizationShiftScheduleEditCurrent,
  PERMISSIONS.organizationShiftReminderSend,
  PERMISSIONS.organizationShiftCalendarSelf,
  PERMISSIONS.organizationShiftRotationManage,
  PERMISSIONS.organizationShiftTemplateManage,
  PERMISSIONS.organizationShiftManage,
  PERMISSIONS.organizationShiftHolidayManage,
];

/** Permission code → the code it cannot work without. */
export const PERMISSION_REQUIRES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(SHIFT_ACTIONS.map((code) => [code, PERMISSIONS.organizationShiftRead])),
  [PERMISSIONS.organizationShiftGenerateCurrent]: PERMISSIONS.organizationShiftGenerate,
  [PERMISSIONS.organizationAttendanceSync]: PERMISSIONS.organizationAttendanceRead,
  [PERMISSIONS.organizationLeaveSubmit]: PERMISSIONS.organizationLeaveRead,
  [PERMISSIONS.organizationLeaveManage]: PERMISSIONS.organizationLeaveSubmit,
};

/** Codes rendered indented under the permission they extend. */
export const NESTED_PERMISSIONS: ReadonlySet<string> = new Set([
  PERMISSIONS.organizationShiftGenerateCurrent,
]);

function requirementsOf(code: string): string[] {
  const chain: string[] = [];
  let current = PERMISSION_REQUIRES[code];
  while (current) {
    chain.push(current);
    current = PERMISSION_REQUIRES[current];
  }
  return chain;
}

/** Adds every permission the given codes depend on. */
export function withRequiredPermissions(codes: Iterable<string>): string[] {
  const result = new Set<string>();
  for (const code of codes) {
    result.add(code);
    for (const required of requirementsOf(code)) result.add(required);
  }
  return [...result];
}

/**
 * Selecting a code also selects what it requires.
 * Deselecting a code also deselects everything that requires it.
 */
export function togglePermissionCodes(
  selected: Iterable<string>,
  codes: readonly string[],
  select: boolean
): string[] {
  if (select) return withRequiredPermissions([...selected, ...codes]);
  const removed = new Set(codes);
  return [...selected].filter(
    (code) => !removed.has(code) && !requirementsOf(code).some((req) => removed.has(req))
  );
}
