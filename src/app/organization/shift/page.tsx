"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { handleGuestForbiddenResponse } from "@/lib/apiClient";
import { useLang } from "@/lib/i18n";
import { useToast } from "@/components/ui/ToastProvider";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonKpiGrid } from "@/components/ui/skeletons";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { HolidaysPanel } from "@/components/organization/shift/HolidaysPanel";
import {
  ActionMenu,
  MonthNav,
  SectionHeader,
  Segmented,
  ShiftChip,
  ShiftDot,
  ShiftPanel,
  fieldClass,
  ghostButton,
  primaryButton,
  rowButton,
  secondaryButton,
  shiftKind,
  shiftLabel,
  shiftToneClass,
  tdClass,
  thClass,
  tr,
  type ShiftKind,
} from "@/components/organization/shift/ShiftUi";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  Download,
  Info,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

type ShiftCode = "D/S" | "N/S" | "1" | "4";

type ShiftMaster = {
  id: number;
  shift_code: string;
  shift_name_en: string | null;
  shift_name_cn: string | null;
  start_time: string;
  end_time: string;
  paid_hours?: number | null;
  break_minutes?: number | null;
  ot_start_time?: string | null;
  shift_category: string;
  effective_from?: string | null;
  is_active: number | boolean;
  disabled_from?: string | null;
};

type ScheduleType = "D" | "N" | "1" | "4" | "OFF";
type OrganizationLanguage = "en" | "cn";
const TAB_KEYS = ["overview", "schedule", "calendar", "rotation", "template", "master", "holidays"] as const;
type ActiveTab = (typeof TAB_KEYS)[number];

type FixedTemplateRow = {
  employee_no: string;
  weekday: number;
  shift_code: string;
};

const TEMPLATE_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const; // Mon..Sun (JS getDay)
const TEMPLATE_CODES = ["D", "N", "1", "4", "OFF"] as const;
const SCHEDULE_HIGHLIGHT_STORAGE_KEY = "shift.schedule.columnHighlights.v1";

type ScheduleHighlightPrefs = { rest: boolean; rotation: boolean };

function readScheduleHighlightPrefs(): ScheduleHighlightPrefs {
  try {
    const raw = window.localStorage.getItem(SCHEDULE_HIGHLIGHT_STORAGE_KEY);
    if (!raw) return { rest: true, rotation: true };
    const parsed = JSON.parse(raw) as Partial<ScheduleHighlightPrefs>;
    return { rest: parsed.rest !== false, rotation: parsed.rotation !== false };
  } catch {
    return { rest: true, rotation: true };
  }
}

type OrganizationEmployee = {
  id: number;
  employee_no: string;
  manager_id: number | null;
  name_en: string | null;
  name_cn: string | null;
  division_name_en: string | null;
  division_name_cn: string | null;
  position_id: number | null;
  employment_status:
    | "Active"
    | "On Leave"
    | "Inactive"
    | "Resigned"
    | "Terminated"
    | null;
  include_in_schedule?: boolean | number | string | null;
};

type OrganizationEmployeeResponse = {
  data: OrganizationEmployee[];
};

type ShiftAssignment = {
  shift: ShiftCode | null;
  excluded: boolean;
};

type AssignmentApiRow = {
  id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  shift_code: ShiftCode;
  is_excluded: number | boolean;
};

type RotationRule = {
  id: number;
  rule_name: string;
  rotation_type: string;
  effective_date: string;
  first_rotation_day: number;
  second_rotation_day: number;
  transition_off_days: number;
  is_active: number | boolean;
};

type RotationMemberApiRow = {
  id: number;
  rotation_rule_id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en?: string | null;
  name_cn?: string | null;
  pair_group: string;
  rotation_day: number | null;
  initial_shift: ShiftCode;
  rotation_order: number;
  is_active: number | boolean;
};

type OffDayApiRow = {
  id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en?: string | null;
  name_cn?: string | null;
  off_date: string;
  is_fixed: number | boolean;
  created_by?: number | null;
  fixed_at?: string | null;
};

type PersonalOffDay = {
  id: string;
  employeeId: string;
  date: string;
  fixed: boolean;
  databaseId?: number;
};

type ShiftScheduleChange = {
  id: number;
  employee_no: string;
  change_date: string;
  from_shift: "D/S" | "N/S";
  to_shift: "D/S" | "N/S";
  off_date: string | null;
  rotation_rule_id: number | null;
};

type CalendarWorkSchedule = {
  id: string;
  employeeId: string;
  date: string;
  scheduleType: "D" | "1" | "4" | "OFF";
  databaseId?: number;
};

// D = holiday duty (national holiday, Fixed employees only).
type CalendarDraftValue = "D" | "1" | "4" | "OFF" | null;

type RotationMember = {
  id: number;
  employeeId: string;
  userId: number;
  name: string;
  nameCn?: string;
  department: string;
  departmentCn?: string;
  shift: ShiftCode | null;
  excluded: boolean;
};

type ScheduleRow = {
  employeeId: string;
  name: string;
  nameCn?: string;
  department: string;
  departmentCn?: string;
  fixed?: boolean;
  schedule: ScheduleType[];
};

type PairSelection = {
  first: string;
  second: string;
};

const API_BASE = "/api/organization/shift-management";

const SHIFT_TEXT = {
  title: ["Shift Management", "班次管理"],
  overview: ["Overview", "概览"],
  shiftMaster: ["Shift Master", "班次主数据"],
  rotation: ["Rotation", "轮班"],
  schedule: ["Schedule", "排班"],
  dayShift: ["Day Shift", "白班"],
  nightShift: ["Night Shift", "夜班"],
  time: ["Time", "时间"],
  status: ["Status", "状态"],
  active: ["Active", "启用"],
  inactive: ["Inactive", "停用"],
  smartLogisticRotation: ["Smart Logistic Rotation", "智能物流轮班"],
  employees: ["Employees", "员工"],
  rotationType: ["Rotation Type", "轮班类型"],
  semiMonthly: ["Semi Monthly", "半月轮班"],
  changeDate: ["Change Date", "换班日期"],
  every15th16th: ["Every 15th / 16th", "每月15日 / 16日"],
  oneFromEachSide: [
    "1 employee from each shift changes per rotation",
    "每次轮班各有1名员工互换班次",
  ],
  transitionRule: ["Night → Day Transition", "夜班 → 白班过渡"],
  oneDayOff: ["1 Day OFF", "休息1天"],
  members: ["Members", "成员"],
  pairConfiguration: ["Rotation Pair Configuration", "轮班配对配置"],
  pairConfigurationDescription: [
    "Choose which employees work together as Pair A and Pair B.",
    "选择哪些员工组成 A 组和 B 组。",
  ],
  pairA: ["Pair A", "A 组"],
  pairB: ["Pair B", "B 组"],
  employeeOne: ["Employee 1", "员工 1"],
  employeeTwo: ["Employee 2", "员工 2"],
  selectEmployee: ["Select employee...", "选择员工..."],
  saveRotationPairs: ["Save Rotation Pairs", "保存轮班配对"],
  rotationPairsSaved: ["Rotation pairs saved.", "轮班配对已保存。"],
  pairValidation: ["Please select four different employees for Pair A and Pair B.", "请为 A 组和 B 组选择四名不同的员工。"],
  excluded: ["Excluded", "排除"],
  fixedDay: ["Fixed Day Shift", "固定白班"],
  search: ["Search employee...", "搜索员工..."],
  allDepartments: ["All Divisions", "全部部门"],
  allShifts: ["All Shifts", "全部班次"],
  day: ["DAY", "白班"],
  night: ["NIGHT", "夜班"],
  off: ["OFF", "休息"],
  generate: ["Generate Schedule", "生成排班"],
  generateSuccess: ["Schedule generated successfully.", "排班生成成功。"],
  exportExcel: ["Export Excel", "导出 Excel"],
  today: ["Today", "今天"],
  employee: ["Employee", "员工"],
  department: ["Division", "部门"],
  action: ["Action", "操作"],
  code: ["Code", "代码"],
  rotate: ["ROTATE", "轮班"],
  addShift: ["Add Shift", "新增班次"],
  edit: ["Edit", "编辑"],
  noData: ["No data found", "没有数据"],
  rotationPeriod: ["Rotation Period", "轮班周期"],
  periodOne: ["01 – 14", "01 – 14日"],
  periodTwo: ["15 – 16 / 17 – End", "15 – 16日 / 17日 – 月末"],
  scheduleRule: ["Night → OFF → Day", "夜班 → 休息 → 白班"],
  rotationRule: ["Rotation Rule", "轮班规则"],
  fixed: ["Fixed", "固定"],
  myOffCalendar: ["My OFF Calendar", "我的休息日历"],
  calendar: ["Calendar", "日历"],
  offCalendarSubtitle: [
    "Choose your personal OFF days, then fix them.",
    "选择个人休息日，然后锁定。",
  ],
  resetUnfixed: ["Reset", "重置"],
  fixedOff: ["Fixed OFF", "已锁定休息"],
  selectedOff: ["Selected OFF", "已选择休息"],
  currentAccount: ["Current account", "当前账户"],
  accountNotDetected: [
    "Current account could not be detected. Please sign in again.",
    "无法识别当前账户，请重新登录。",
  ],
  goOffCalendar: ["My OFF Calendar", "我的休息日历"],
  fixedLocked: ["Locked", "已锁定"],
  loading: ["Loading...", "加载中..."],
  saveSuccess: ["Saved", "已保存"],
  supervisorOnly: [
    "You do not have permission to generate schedules.",
    "您没有生成排班的权限。",
  ],
  monthLocked: [
    "This month is already in progress and can no longer be generated.",
    "本月已经开始，不能再生成排班。",
  ],
  generateFutureOnly: [
    "You can only generate schedules for a future month.",
    "只能生成未来月份的排班。",
  ],
  more: ["more", "人"],
 showLess: ["show less", "收起"],
} as const;

function text(key: keyof typeof SHIFT_TEXT, language: OrganizationLanguage) {
  return SHIFT_TEXT[key][language === "cn" ? 1 : 0];
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function getCalendarCells(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const mondayOffset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = getDaysInMonth(year, month);

  return Array.from(
    { length: mondayOffset + daysInMonth },
    (_, index) => (index < mondayOffset ? null : index - mondayOffset + 1),
  );
}

function toBoolean(value: unknown) {
  return value === true || value === 1 || value === "1";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
  });

  const contentType = response.headers.get("content-type") ?? "";
  const raw = await response.text();

  if (!contentType.includes("application/json")) {
    const preview = raw.slice(0, 250).replace(/\s+/g, " ");
    throw new Error(
      `API ${url} returned ${response.status} ${response.statusText} instead of JSON. ${preview}`,
    );
  }

  let payload: unknown;
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(`API ${url} returned invalid JSON.`);
  }

  if (!response.ok) {
    if (handleGuestForbiddenResponse(response.status, payload, init?.method)) {
      throw new Error("Not allowed, please login.");
    }
    const error =
      typeof payload === "object" && payload !== null && "error" in payload
        ? String((payload as { error?: unknown }).error ?? "API request failed")
        : "API request failed";
    throw new Error(error);
  }

  return payload as T;
}

const MANAGEMENT_DIVISION_EN = "Management";
const MANAGEMENT_DIVISION_CN = "管理层";

function mapOrganizationEmployee(
  employee: OrganizationEmployee,
  assignment?: ShiftAssignment,
): RotationMember {
  const divisionEn = employee.division_name_en?.trim() || "";
  const divisionCn = employee.division_name_cn?.trim() || "";
  return {
    id: employee.id,
    userId: employee.id,
    employeeId: employee.employee_no,
    name:
      employee.name_en || employee.name_cn || employee.employee_no,
    nameCn: employee.name_cn || undefined,
    department: divisionEn || MANAGEMENT_DIVISION_EN,
    departmentCn:
      divisionCn || divisionEn || MANAGEMENT_DIVISION_CN,
    shift: assignment?.shift ?? null,
    excluded: assignment?.excluded ?? false,
  };
}

function buildValidPairSelections(
  employees: OrganizationEmployee[],
  assignments: Record<string, ShiftAssignment>,
  existingMembers: RotationMemberApiRow[],
): Record<string, PairSelection> {
  const empty: Record<string, PairSelection> = {
    PAIR_A: { first: "", second: "" },
    PAIR_B: { first: "", second: "" },
  };

  const memberMap = new Map(
    employees.map((employee) => [
      employee.employee_no,
      mapOrganizationEmployee(employee, assignments[employee.employee_no]),
    ]),
  );

  const isEligible = (employeeNo: string) => {
    const member = memberMap.get(employeeNo);
    return Boolean(member && !member.excluded && member.shift);
  };

  const isValidPair = (group: string) => {
    const members = existingMembers
      .filter((member) => member.pair_group === group)
      .sort((a, b) => a.rotation_order - b.rotation_order);

    if (members.length !== 2) return null;
    if (!members.every((member) => isEligible(member.employee_no))) return null;

    const first = memberMap.get(members[0].employee_no);
    const second = memberMap.get(members[1].employee_no);

    if (!first?.shift || !second?.shift || first.shift === second.shift) return null;

    return {
      first: members[0].employee_no,
      second: members[1].employee_no,
    };
  };

  const existingA = isValidPair("PAIR_A");
  const existingB = isValidPair("PAIR_B");

  if (
    existingA &&
    existingB &&
    new Set([existingA.first, existingA.second, existingB.first, existingB.second]).size === 4
  ) {
    return { PAIR_A: existingA, PAIR_B: existingB };
  }

  const eligible: RotationMember[] = employees.flatMap((employee) => {
    const member = memberMap.get(employee.employee_no);
    if (!member || !member.shift || member.excluded) return [];
    return [member];
  });

  const dayMembers = eligible.filter((member) => member.shift === "D/S");
  const nightMembers = eligible.filter((member) => member.shift === "N/S");

  if (dayMembers.length < 2 || nightMembers.length < 2) {
    return empty;
  }

  // Pair A and Pair B must each contain exactly one D/S and one N/S employee.
  return {
    PAIR_A: {
      first: dayMembers[0].employeeId,
      second: nightMembers[0].employeeId,
    },
    PAIR_B: {
      first: dayMembers[1].employeeId,
      second: nightMembers[1].employeeId,
    },
  };
}

function masterFor(masters: ShiftMaster[], kind: ShiftKind) {
  const code = kind === "D" ? "D/S" : kind === "N" ? "N/S" : kind;
  return masters.find((master) => master.shift_code === code);
}

function masterTime(master: ShiftMaster) {
  return `${master.start_time.slice(0, 5)}–${master.end_time.slice(0, 5)}`;
}

function shiftDetail(masters: ShiftMaster[], kind: ShiftKind, language: OrganizationLanguage) {
  if (kind === "OFF") return tr(language, "Day off", "休息日");
  const master = masterFor(masters, kind);
  return master ? masterTime(master) : kind;
}

function masterName(master: ShiftMaster, language: OrganizationLanguage) {
  return language === "cn"
    ? master.shift_name_cn || master.shift_name_en || master.shift_code
    : master.shift_name_en || master.shift_name_cn || master.shift_code;
}

function ShiftLegend({
  masters,
  language,
  kinds = TEMPLATE_CODES,
}: {
  masters: ShiftMaster[];
  language: OrganizationLanguage;
  kinds?: readonly ShiftKind[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {kinds.map((kind) => (
        <span key={kind} className="inline-flex items-center gap-1.5 text-xs text-text-muted">
          <ShiftChip kind={kind} language={language} />
          {shiftDetail(masters, kind, language)}
        </span>
      ))}
    </div>
  );
}

function RotationTimeline({
  rule,
  language,
}: {
  rule: RotationRule | undefined;
  language: OrganizationLanguage;
}) {
  const now = new Date();
  const todayDay = now.getDate();
  const lastDay = getDaysInMonth(now.getFullYear(), now.getMonth());
  const a = Number(rule?.first_rotation_day ?? 15);
  const b = Number(rule?.second_rotation_day ?? 16);
  const first = Math.min(a, b);
  const second = Math.max(a, b);
  const segments = [
    { from: 1, to: first - 1, label: tr(language, "First period", "上半月") },
    { from: first, to: second, label: tr(language, "Rotation days", "换班日") },
    { from: second + 1, to: lastDay, label: tr(language, "Second period", "下半月") },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5 sm:flex-row">
        {segments.map((segment) => {
          const active = todayDay >= segment.from && todayDay <= segment.to;
          return (
            <div
              key={segment.label}
              style={{ flexGrow: Math.max(segment.to - segment.from + 1, 6), flexBasis: 0 }}
              className={`rounded-lg px-3 py-2.5 ${active ? "bg-accent-soft" : "bg-surface-hover"}`}
            >
              <p className={`text-[13px] font-semibold ${active ? "text-accent" : "text-text"}`}>
                {segment.from === segment.to ? segment.from : `${segment.from} – ${segment.to}`}
              </p>
              <p className="text-xs text-text-muted">
                {segment.label}
                {active ? tr(language, " · now", " · 当前") : ""}
              </p>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-text-muted">
        <span>{tr(language, "Night to day transition:", "夜班转白班：")}</span>
        <ShiftChip kind="N" language={language} />
        <ArrowRight size={13} aria-hidden="true" />
        <ShiftChip kind="OFF" language={language} />
        <ArrowRight size={13} aria-hidden="true" />
        <ShiftChip kind="D" language={language} />
      </div>
    </div>
  );
}

type CurrentLoginAccount = {
  id?: number | null;
  employeeNo?: string | null;
  name_en?: string | null;
  name_cn?: string | null;
  roleName?: string | null;
  role?: string | null;
};

type CurrentLoginResponse = {
  account: CurrentLoginAccount | null;
};

function MyOffCalendar({
  language,
  organizationEmployees,
  shiftMasters,
  personalOffDays,
  currentEmployeeId,
  authLoading,
  onPersonalOffDaysChange,
  onScheduleChanged,
  isFixedEmployee,
  canEdit,
}: {
  language: OrganizationLanguage;
  organizationEmployees: OrganizationEmployee[];
  shiftMasters: ShiftMaster[];
  personalOffDays: PersonalOffDay[];
  currentEmployeeId: string | null;
  authLoading: boolean;
  onPersonalOffDaysChange: (days: PersonalOffDay[]) => void;
  onScheduleChanged?: () => void;
  /** Fixed = not in an active rotation. Only Fixed employees can pick D on holidays. */
  isFixedEmployee: boolean;
  canEdit: boolean;
}) {
  const { error: toastError } = useToast();
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [workSchedules, setWorkSchedules] = useState<CalendarWorkSchedule[]>([]);
  const [shiftScheduleChanges, setShiftScheduleChanges] =
    useState<ShiftScheduleChange[]>([]);
  const [pendingCalendarChanges, setPendingCalendarChanges] =
    useState<Record<string, CalendarDraftValue>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthPrefix = `${year}-${pad(month + 1)}-`;
  const monthName = currentDate.toLocaleString(
    language === "cn" ? "zh-CN" : "en-US",
    { month: "long", year: "numeric" },
  );

  useEffect(() => {
    let cancelled = false;

    async function loadCalendarWorkSchedules() {
      if (!currentEmployeeId) {
        setWorkSchedules([]);
        return;
      }

      try {
        const payload = await fetchJson<{
          data?: Array<{
            id: number;
            employee_no: string;
            schedule_date: string;
            schedule_type: ScheduleType;
            rotation_rule_id?: number | null;
          }>;
        }>(
          `${API_BASE}/schedules?year=${year}&month=${month + 1}&employeeNo=${encodeURIComponent(
            currentEmployeeId,
          )}`,
        );

        if (cancelled) return;

        const rows = (payload.data ?? [])
          .filter(
            (row) =>
              (row.schedule_type === "1" ||
                row.schedule_type === "4" ||
                row.schedule_type === "OFF" ||
                // Manual holiday duty only (generated D has a rotation rule id).
                (row.schedule_type === "D" && row.rotation_rule_id == null)) &&
              row.employee_no === currentEmployeeId,
          )
          .map<CalendarWorkSchedule>((row) => ({
            id: String(row.id),
            employeeId: row.employee_no,
            date: String(row.schedule_date).slice(0, 10),
            scheduleType: row.schedule_type as "D" | "1" | "4" | "OFF",
            databaseId: row.id,
          }));

        setWorkSchedules(rows);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load calendar work schedules", error);
          setWorkSchedules([]);
        }
      }
    }

    void loadCalendarWorkSchedules();

    return () => {
      cancelled = true;
    };
  }, [currentEmployeeId, year, month]);

  const [publicHolidayMap, setPublicHolidayMap] = useState<
    Map<string, { nameEn: string; nameCn: string }>
  >(new Map());

  useEffect(() => {
    let cancelled = false;

    async function loadPublicHolidays() {
      try {
        const payload = await fetchJson<{
          data?: Array<{ holiday_date: string; name_en: string | null; name_cn: string | null }>;
        }>(`${API_BASE}/holidays?year=${year}&month=${month + 1}`);

        if (cancelled) return;

        setPublicHolidayMap(
          new Map(
            (payload.data ?? []).map((row) => [
              String(row.holiday_date).slice(0, 10),
              {
                nameEn: row.name_en ?? "",
                nameCn: row.name_cn ?? row.name_en ?? "",
              },
            ]),
          ),
        );
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load public holidays", error);
          setPublicHolidayMap(new Map());
        }
      }
    }

    void loadPublicHolidays();

    return () => {
      cancelled = true;
    };
  }, [year, month]);

  useEffect(() => {
    let cancelled = false;

    async function loadShiftScheduleChanges() {
      try {
        const payload = await fetchJson<{
          data?: ShiftScheduleChange[];
        }>(
          `${API_BASE}/changes?year=${year}&month=${month + 1}`,
        );

        if (cancelled) return;

        setShiftScheduleChanges(payload.data ?? []);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load shift schedule changes", error);
          setShiftScheduleChanges([]);
        }
      }
    }

    void loadShiftScheduleChanges();

    return () => {
      cancelled = true;
    };
  }, [year, month]);

  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const myDays = useMemo(
    () => personalOffDays.filter((item) => item.employeeId === currentEmployeeId),
    [personalOffDays, currentEmployeeId],
  );

  const myDayMap = useMemo(
    () => new Map(myDays.map((item) => [item.date, item])),
    [myDays],
  );

  const workScheduleMap = useMemo(
    () =>
      new Map(
        workSchedules
          .filter((item) => item.employeeId === currentEmployeeId)
          .map((item) => [item.date, item]),
      ),
    [workSchedules, currentEmployeeId],
  );

  const myShiftChanges = useMemo(
    () =>
      shiftScheduleChanges.filter(
        (item) => item.employee_no === currentEmployeeId,
      ),
    [shiftScheduleChanges, currentEmployeeId],
  );

  const myChangeDateMap = useMemo(
    () =>
      new Map(
        myShiftChanges.map((item) => [
          String(item.change_date).slice(0, 10),
          item,
        ]),
      ),
    [myShiftChanges],
  );

  const myChangeOffDateMap = useMemo(
    () =>
      new Map(
        myShiftChanges
          .filter((item) => item.off_date)
          .map((item) => [
            String(item.off_date).slice(0, 10),
            item,
          ]),
      ),
    [myShiftChanges],
  );

  const allChangesByDate = useMemo(() => {
    const map = new Map<string, ShiftScheduleChange[]>();

    for (const item of shiftScheduleChanges) {
      const key = String(item.change_date).slice(0, 10);
      const current = map.get(key) ?? [];
      current.push(item);
      map.set(key, current);
    }

    return map;
  }, [shiftScheduleChanges]);

  const allChangeOffsByDate = useMemo(() => {
    const map = new Map<string, ShiftScheduleChange[]>();

    for (const item of shiftScheduleChanges) {
      if (!item.off_date) continue;

      const key = String(item.off_date).slice(0, 10);
      const current = map.get(key) ?? [];
      current.push(item);
      map.set(key, current);
    }

    return map;
  }, [shiftScheduleChanges]);

  const otherOffsByDate = useMemo(() => {
    const map = new Map<string, string[]>();

    for (const item of personalOffDays) {
      if (item.employeeId === currentEmployeeId) continue;

      const employee = organizationEmployees.find(
        (entry) => entry.employee_no === item.employeeId,
      );

      const label =
        language === "cn"
          ? employee?.name_cn || employee?.name_en || item.employeeId
          : employee?.name_en || employee?.name_cn || item.employeeId;

      const current = map.get(item.date) ?? [];
      if (!current.includes(label)) {
        current.push(label);
      }
      map.set(item.date, current);
    }

    return map;
  }, [personalOffDays, currentEmployeeId, organizationEmployees, language]);

  const currentEmployee = useMemo(
    () => organizationEmployees.find((employee) => employee.employee_no === currentEmployeeId),
    [organizationEmployees, currentEmployeeId],
  );

  const usesScheduleOffFallback = !currentEmployee;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset drafts when the calendar identity changes
    setPendingCalendarChanges({});
  }, [currentEmployeeId, year, month]);

  const calendarCells = useMemo(
    () => getCalendarCells(year, month),
    [year, month],
  );

  const todayForOffCalendar = new Date();
  const currentCalendarYear = todayForOffCalendar.getFullYear();
  const currentCalendarMonth = todayForOffCalendar.getMonth() + 1;
  const selectedCalendarMonth = month + 1;
  const isFutureOffMonth =
    canEdit &&
    (year > currentCalendarYear ||
      (year === currentCalendarYear && selectedCalendarMonth > currentCalendarMonth));

  function hasPendingCalendarChange(date: string) {
    return Object.prototype.hasOwnProperty.call(
      pendingCalendarChanges,
      date,
    );
  }

  function getBaseCalendarValue(
    date: string,
    existingWork?: CalendarWorkSchedule,
    existingOff?: PersonalOffDay,
  ): CalendarDraftValue {
    if (existingWork?.date === date) {
      return existingWork.scheduleType;
    }

    if (existingOff?.date === date) {
      return "OFF";
    }

    return null;
  }

  function chooseDateValue(key: string, value: CalendarDraftValue) {
    if (!isFutureOffMonth || !currentEmployeeId || saving) return;

    const existingWork = workScheduleMap.get(key);
    const existingOff = myDayMap.get(key);
    const shiftChange = myChangeDateMap.get(key);

    // Rotation OFF, fixed manual OFF and NIGHT rotation dates are always locked.
    if (myChangeOffDateMap.get(key) || existingOff?.fixed || shiftChange?.to_shift === "N/S") return;
    // DAY rotation only toggles between DAY (null) and OFF.
    if (shiftChange?.to_shift === "D/S" && value !== null && value !== "OFF") return;
    if (value === "D" && !(publicHolidayMap.has(key) && isFixedEmployee)) return;

    const base = getBaseCalendarValue(key, existingWork, existingOff);
    setPendingCalendarChanges((current) => {
      const next = { ...current };
      if (value === base) delete next[key];
      else next[key] = value;
      return next;
    });
    setMessage(null);
  }

  async function savePendingChanges() {
    if (
      !isFutureOffMonth ||
      !currentEmployeeId ||
      saving
    ) {
      return;
    }

    const entries = Object.entries(pendingCalendarChanges);

    if (entries.length === 0) {
      setMessage(
        language === "cn"
          ? "没有需要保存的更改。"
          : "There are no changes to save.",
      );
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      let nextWorkSchedules = [...workSchedules];
      let nextPersonalOffDays = [...personalOffDays];

      for (const [date, desiredValue] of entries) {
        const baseWork = nextWorkSchedules.find(
          (item) =>
            item.employeeId === currentEmployeeId &&
            item.date === date,
        );
        const baseOff = nextPersonalOffDays.find(
          (item) =>
            item.employeeId === currentEmployeeId &&
            item.date === date,
        );
        const shiftChange = myChangeDateMap.get(date);
        const shiftChangeOff = myChangeOffDateMap.get(date);

        // Never change locked rotation OFF/NIGHT dates or fixed OFF dates.
        if (shiftChangeOff || baseOff?.fixed || shiftChange?.to_shift === "N/S") {
          continue;
        }

        if (desiredValue === "1" || desiredValue === "4" || desiredValue === "D") {
          if (baseOff && !baseOff.fixed) {
            await fetchJson(`${API_BASE}/off-days`, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                employeeNo: currentEmployeeId,
                date,
              }),
            });

            nextPersonalOffDays = nextPersonalOffDays.filter(
              (item) => item.id !== baseOff.id,
            );
          }

          await fetchJson(`${API_BASE}/schedules`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeNo: currentEmployeeId,
              date,
              scheduleType: desiredValue,
            }),
          });

          nextWorkSchedules = [
            ...nextWorkSchedules.filter(
              (item) =>
                !(
                  item.employeeId === currentEmployeeId &&
                  item.date === date
                ),
            ),
            {
              id: baseWork?.id ?? `${currentEmployeeId}-${date}`,
              employeeId: currentEmployeeId,
              date,
              scheduleType: desiredValue,
              databaseId: baseWork?.databaseId,
            },
          ];

          continue;
        }

        if (desiredValue === "OFF") {
          if (usesScheduleOffFallback) {
            await fetchJson(`${API_BASE}/schedules`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                employeeNo: currentEmployeeId,
                date,
                scheduleType: "OFF",
              }),
            });

            nextWorkSchedules = [
              ...nextWorkSchedules.filter(
                (item) =>
                  !(
                    item.employeeId === currentEmployeeId &&
                    item.date === date
                  ),
              ),
              {
                id: baseWork?.id ?? `${currentEmployeeId}-${date}`,
                employeeId: currentEmployeeId,
                date,
                scheduleType: "OFF",
                databaseId: baseWork?.databaseId,
              },
            ];

            continue;
          }

          if (baseWork) {
            await fetchJson(`${API_BASE}/schedules`, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                employeeNo: currentEmployeeId,
                date,
              }),
            });

            nextWorkSchedules = nextWorkSchedules.filter(
              (item) =>
                !(
                  item.employeeId === currentEmployeeId &&
                  item.date === date
                ),
            );
          }

          if (!baseOff) {
            const payload = await fetchJson<{ data?: OffDayApiRow[] }>(
              `${API_BASE}/off-days`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  employeeNo: currentEmployeeId,
                  dates: [date],
                  fixed: true,
                }),
              },
            );

            const offRow = (payload.data ?? []).find(
              (row) => String(row.off_date).slice(0, 10) === date,
            );

            if (offRow) {
              nextPersonalOffDays = [
                ...nextPersonalOffDays.filter(
                  (item) =>
                    !(
                      item.employeeId === currentEmployeeId &&
                      item.date === date
                    ),
                ),
                {
                  id: String(offRow.id),
                  employeeId: offRow.employee_no,
                  date,
                  fixed: toBoolean(offRow.is_fixed),
                  databaseId: offRow.id,
                },
              ];
            }
          }

          continue;
        }

        // desiredValue === null: remove only the manual override.
        if (baseWork) {
          await fetchJson(`${API_BASE}/schedules`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeNo: currentEmployeeId,
              date,
            }),
          });

          nextWorkSchedules = nextWorkSchedules.filter(
            (item) =>
              !(
                item.employeeId === currentEmployeeId &&
                item.date === date
              ),
          );
        }

        if (baseOff && !baseOff.fixed) {
          await fetchJson(`${API_BASE}/off-days`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeNo: currentEmployeeId,
              date,
            }),
          });

          nextPersonalOffDays = nextPersonalOffDays.filter(
            (item) => item.id !== baseOff.id,
          );
        }
      }

      setWorkSchedules(nextWorkSchedules);
      onPersonalOffDaysChange(nextPersonalOffDays);
      setPendingCalendarChanges({});
      onScheduleChanged?.();
      setMessage(
        language === "cn"
          ? "排班更改已保存。"
          : "Schedule changes saved.",
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to save schedule changes.";
      toastError(message);
      setMessage(message);
    } finally {
      setSaving(false);
    }
  }

  async function resetUnfixed() {
    if (!isFutureOffMonth || !currentEmployeeId || saving) return;

    // In a future month, Reset must remove manual overrides even if the row
    // is currently marked fixed. Rotation-generated OFF dates are handled
    // separately through shiftChangeOff and are never removed here.
    const resetDates = new Set(
      myDays.map((item) => item.date).filter((date) => date.startsWith(monthPrefix)),
    );

    // Saved 1 / 4 / OFF overrides can also live in shift_schedules.
    // Include them so Reset can remove those database records as well.
    for (const item of workSchedules) {
      if (item.employeeId === currentEmployeeId) {
        resetDates.add(item.date);
      }
    }

    for (const date of Object.keys(pendingCalendarChanges)) {
      resetDates.add(date);
    }

    if (resetDates.size === 0) {
      setMessage(
        language === "cn"
          ? "没有需要重置的手动更改。"
          : "There are no manual changes to reset.",
      );
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      let nextWorkSchedules = [...workSchedules];
      let nextPersonalOffDays = [...personalOffDays];

      for (const date of resetDates) {
        const existingWork = nextWorkSchedules.find(
          (item) =>
            item.employeeId === currentEmployeeId &&
            item.date === date,
        );
        const existingOff = nextPersonalOffDays.find(
          (item) =>
            item.employeeId === currentEmployeeId &&
            item.date === date,
        );
        const shiftChangeOff = myChangeOffDateMap.get(date);

        // Never reset a rotation-generated OFF date.
        // Manual overrides can be reset even on a NIGHT rotation date because
        // Reset removes only the manual DB override and leaves the rotation rule intact.
        if (shiftChangeOff) {
          continue;
        }

        // Remove manual work schedule overrides (1 / 4 / OFF) from DB.
        if (existingWork) {
          await fetchJson(`${API_BASE}/schedules`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeNo: currentEmployeeId,
              date,
            }),
          });

          nextWorkSchedules = nextWorkSchedules.filter(
            (item) =>
              !(
                item.employeeId === currentEmployeeId &&
                item.date === date
              ),
          );
        }

        // Remove manual personal OFF from DB, including rows previously marked fixed.
        // Reset is allowed for future months, so Fixed only controls calendar editing;
        // it does not prevent a future-month Reset from clearing the manual override.
        if (existingOff) {
          await fetchJson(`${API_BASE}/off-days`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeNo: currentEmployeeId,
              date,
            }),
          });

          nextPersonalOffDays = nextPersonalOffDays.filter(
            (item) => item.id !== existingOff.id,
          );
        }
      }

      setWorkSchedules(nextWorkSchedules);
      onPersonalOffDaysChange(nextPersonalOffDays);
      setPendingCalendarChanges({});
      onScheduleChanged?.();
      setMessage(
        language === "cn"
          ? "手动更改已重置并从数据库删除。"
          : "Manual changes were reset and removed from the database.",
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to reset unfixed changes.";
      toastError(message);
      setMessage(message);
    } finally {
      setSaving(false);
    }
  }

  const accountLabel = currentEmployee
    ? language === "cn"
      ? currentEmployee.name_cn || currentEmployee.name_en || currentEmployee.employee_no
      : currentEmployee.name_en || currentEmployee.name_cn || currentEmployee.employee_no
    : currentEmployeeId || "—";

  function dayInfo(day: number) {
    const key = dateKey(year, month, day);
    const off = myDayMap.get(key);
    const work = workScheduleMap.get(key);
    const shiftChange = myChangeDateMap.get(key);
    const shiftChangeOff = myChangeOffDateMap.get(key);
    const isPending = hasPendingCalendarChange(key);
    const holiday = publicHolidayMap.get(key);
    const isLocked = Boolean(off?.fixed || shiftChangeOff || shiftChange?.to_shift === "N/S");
    const status: CalendarDraftValue = isPending
      ? pendingCalendarChanges[key]
      : shiftChangeOff
        ? "OFF"
        : work?.scheduleType ?? (off ? "OFF" : null);
    const showShiftChange = Boolean(shiftChange && !(shiftChange.to_shift === "D/S" && status === "OFF"));

    const nameOf = (employeeNo: string) => {
      const employee = organizationEmployees.find((entry) => entry.employee_no === employeeNo);
      return language === "cn"
        ? employee?.name_cn || employee?.name_en || employeeNo
        : employee?.name_en || employee?.name_cn || employeeNo;
    };
    const offEntries = [
      ...(allChangeOffsByDate.get(key) ?? [])
        .filter((item) => item.employee_no !== currentEmployeeId)
        .map((item) => nameOf(item.employee_no)),
      ...(otherOffsByDate.get(key) ?? []),
    ];
    const offNames = new Set(offEntries);
    const people: { id: string; name: string; kind: ShiftKind; title: string }[] = [
      ...(allChangesByDate.get(key) ?? [])
        .filter((item) => item.employee_no !== currentEmployeeId)
        .map((item) => {
          const name = nameOf(item.employee_no);
          return {
            id: `change-${item.id}`,
            name,
            kind: (item.to_shift === "D/S" ? "D" : "N") as ShiftKind,
            title: `${name}: ${item.from_shift} → ${item.to_shift}`,
          };
        })
        .filter((item) => !offNames.has(item.name)),
      ...Array.from(offNames).map((name) => ({
        id: `off-${name}`,
        name,
        kind: "OFF" as ShiftKind,
        title: `${name}: ${shiftLabel("OFF", language)}`,
      })),
    ];

    return { key, shiftChange, isPending, holiday, isLocked, status, showShiftChange, people };
  }

  const defaultDay = year === today.getFullYear() && month === today.getMonth() ? today.getDate() : 1;
  const activeDay = selectedDate && selectedDate.startsWith(monthPrefix) ? Number(selectedDate.slice(8, 10)) : defaultDay;
  const selected = dayInfo(activeDay);
  const selectedLabel = new Date(year, month, activeDay).toLocaleDateString(language === "cn" ? "zh-CN" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const pendingCount = Object.keys(pendingCalendarChanges).length;
  const nextEditableMonth = new Date(currentCalendarYear, currentCalendarMonth, 1);
  const nextEditableLabel = nextEditableMonth.toLocaleString(language === "cn" ? "zh-CN" : "en-US", {
    month: "long",
    year: "numeric",
  });
  const holidayName = (holiday: { nameEn: string; nameCn: string }) =>
    language === "cn" ? holiday.nameCn || holiday.nameEn : holiday.nameEn || holiday.nameCn;
  const statusLabel = (value: NonNullable<CalendarDraftValue>) =>
    value === "D" ? tr(language, "Duty", "值班") : shiftLabel(value, language);

  const isDayRotation = selected.shiftChange?.to_shift === "D/S";
  const choices: { value: CalendarDraftValue; kind: ShiftKind; label: string; detail: string }[] = isDayRotation
    ? [
        { value: null, kind: "D", label: shiftLabel("D", language), detail: tr(language, "Keep rotation day shift", "保持轮班白班") },
        { value: "OFF", kind: "OFF", label: shiftLabel("OFF", language), detail: shiftDetail(shiftMasters, "OFF", language) },
      ]
    : ([
        "1",
        "4",
        "OFF",
        ...(selected.holiday && isFixedEmployee ? (["D"] as const) : []),
      ] as const).map((value) => ({
        value,
        kind: value,
        label: statusLabel(value),
        detail: value === "D" ? tr(language, "Holiday duty", "节假日上班") : shiftDetail(shiftMasters, value, language),
      }));
  const canEditSelected = isFutureOffMonth && Boolean(currentEmployeeId) && !authLoading && !saving && !selected.isLocked;
  const trailingCells = (7 - (calendarCells.length % 7)) % 7;

  return (
    <div className="space-y-4">
      <SectionHeader
        title={tr(language, "My calendar", "我的日历")}
        description={
          canEdit
            ? tr(
                language,
                "Choose your own shifts for future months and see when teammates are off.",
                "为未来月份选择自己的班次，并查看同事的休息安排。",
              )
            : tr(
                language,
                "See your own shifts and when teammates are off.",
                "查看自己的班次和同事的休息安排。",
              )
        }
        actions={
          <span className="text-[13px] text-text-muted">
            {tr(language, "Account", "账户")}:{" "}
            <span className="font-semibold text-text">{authLoading ? text("loading", language) : accountLabel}</span>
          </span>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthNav
          label={monthName}
          language={language}
          onPrev={() => setCurrentDate(new Date(year, month - 1, 1))}
          onNext={() => setCurrentDate(new Date(year, month + 1, 1))}
          onToday={() => setCurrentDate(new Date())}
        />
        {isFutureOffMonth && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={!currentEmployeeId || authLoading || saving}
              className={ghostButton}
            >
              {tr(language, "Clear month", "清空本月")}
            </button>
            <button
              type="button"
              onClick={() => setPendingCalendarChanges({})}
              disabled={saving || pendingCount === 0}
              className={secondaryButton}
            >
              {tr(language, "Discard", "放弃")}
            </button>
            <button
              type="button"
              onClick={() => void savePendingChanges()}
              disabled={!currentEmployeeId || authLoading || saving || pendingCount === 0}
              className={primaryButton}
            >
              {saving
                ? tr(language, "Saving...", "保存中...")
                : `${tr(language, "Save changes", "保存更改")}${pendingCount ? ` (${pendingCount})` : ""}`}
            </button>
          </div>
        )}
      </div>

      {canEdit && !authLoading && !currentEmployeeId && (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-[13px] text-danger">
          {text("accountNotDetected", language)}
        </p>
      )}

      {canEdit && !isFutureOffMonth && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/25 bg-accent-soft px-4 py-3">
          <p className="flex items-center gap-2 text-[13px] text-text">
            <Info size={16} className="shrink-0 text-accent" aria-hidden="true" />
            {tr(
              language,
              `${monthName} is view only. You can set your shifts for future months.`,
              `${monthName}仅可查看。您可以为未来月份设置班次。`,
            )}
          </p>
          <button type="button" onClick={() => setCurrentDate(nextEditableMonth)} className={secondaryButton}>
            {tr(language, `Go to ${nextEditableLabel}`, `前往${nextEditableLabel}`)}
          </button>
        </div>
      )}

      {message && (
        <p role="status" className="rounded-lg border border-border bg-surface px-4 py-3 text-[13px] text-text">
          {message}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <ShiftPanel className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border bg-surface-hover">
            {(language === "cn" ? ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).map(
              (label) => (
                <div key={label} className="px-2 py-2 text-xs font-semibold text-text-muted">
                  {label}
                </div>
              ),
            )}
          </div>
          <div className="grid grid-cols-7">
            {[...calendarCells, ...Array<null>(trailingCells).fill(null)].map((day, index) => {
              const borders = `border-border-subtle ${index % 7 ? "border-l" : ""} ${index >= 7 ? "border-t" : ""}`;
              if (day === null) {
                return <div key={`empty-${index}`} className={`min-h-24 bg-surface-hover/60 ${borders}`} />;
              }
              const info = dayInfo(day);
              const isToday = info.key === todayKey;
              const isSelected = day === activeDay;
              return (
                <button
                  key={info.key}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={info.key}
                  onClick={() => setSelectedDate(info.key)}
                  className={`flex min-h-24 min-w-0 cursor-pointer flex-col items-stretch gap-1 p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:p-2 ${borders} ${
                    isSelected
                      ? "bg-accent-soft ring-1 ring-inset ring-accent"
                      : info.holiday
                        ? "bg-danger/5 hover:bg-danger/10"
                        : "hover:bg-surface-hover"
                  }`}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-semibold ${
                        isToday ? "bg-accent text-white" : info.holiday ? "text-danger" : "text-text"
                      }`}
                    >
                      {day}
                    </span>
                    {info.isPending ? (
                      <span className="size-2 rounded-full bg-accent" title={tr(language, "Unsaved change", "未保存的更改")} />
                    ) : null}
                  </span>
                  {info.holiday && (
                    <span className="truncate text-[11px] font-medium text-danger" title={holidayName(info.holiday)}>
                      {holidayName(info.holiday)}
                    </span>
                  )}
                  {info.status ? (
                    <ShiftChip kind={info.status} language={language} label={statusLabel(info.status)} className="w-full min-w-0" />
                  ) : info.showShiftChange && info.shiftChange ? (
                    <ShiftChip
                      kind={info.shiftChange.to_shift === "D/S" ? "D" : "N"}
                      language={language}
                      title={`${info.shiftChange.from_shift} → ${info.shiftChange.to_shift}`}
                      className="w-full min-w-0"
                    />
                  ) : null}
                  <span className="hidden space-y-0.5 md:block">
                    {info.people.slice(0, 2).map((person) => (
                      <span key={person.id} title={person.title} className="flex items-center gap-1.5 text-[11px] text-text-muted">
                        <ShiftDot kind={person.kind} />
                        <span className="truncate">{language === "cn" ? person.name : person.name.trim().split(/\s+/)[0]}</span>
                      </span>
                    ))}
                    {info.people.length > 2 && (
                      <span className="block text-[11px] text-text-muted">
                        {tr(language, `+${info.people.length - 2} more`, `+${info.people.length - 2} 人`)}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </ShiftPanel>

        <ShiftPanel className="space-y-4 p-4 xl:sticky xl:top-4">
          <div>
            <h3 className="text-sm font-semibold text-text">{selectedLabel}</h3>
            {selected.holiday && <p className="mt-0.5 text-[13px] text-danger">{holidayName(selected.holiday)}</p>}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-text-muted">{tr(language, "Your shift", "我的班次")}</p>
            {selected.shiftChange && (
              <p className="text-[13px] text-text">
                {tr(language, "Rotation", "轮班")}: {selected.shiftChange.from_shift} → {selected.shiftChange.to_shift}
              </p>
            )}
            {canEditSelected ? (
              <>
                {choices.map((choice) => {
                  const active = selected.status === choice.value;
                  return (
                    <button
                      key={choice.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseDateValue(selected.key, choice.value)}
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        active ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-hover"
                      }`}
                    >
                      <ShiftChip kind={choice.kind} language={language} label={choice.label} className="w-12" />
                      <span className="min-w-0 flex-1 text-[13px] text-text">{choice.detail}</span>
                      {active ? <Check size={15} className="text-accent" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
                {!isDayRotation && selected.status ? (
                  <button type="button" onClick={() => chooseDateValue(selected.key, null)} className={rowButton}>
                    <X size={13} />
                    {tr(language, "Remove entry", "移除设置")}
                  </button>
                ) : null}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-text-muted">
                {selected.status ? (
                  <ShiftChip kind={selected.status} language={language} label={statusLabel(selected.status)} />
                ) : !selected.shiftChange ? (
                  <span>{tr(language, "No personal entry", "无个人设置")}</span>
                ) : null}
                {isFutureOffMonth && selected.isLocked ? (
                  <span className="inline-flex items-center gap-1">
                    <Lock size={13} aria-hidden="true" />
                    {text("fixedLocked", language)}
                  </span>
                ) : null}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border-subtle pt-4">
            <p className="text-xs font-semibold text-text-muted">{tr(language, "Team changes", "团队变动")}</p>
            {selected.people.length ? (
              <ul className="space-y-1.5">
                {selected.people.map((person) => (
                  <li key={person.id} title={person.title} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] text-text">{person.name}</span>
                    <ShiftChip kind={person.kind} language={language} className="shrink-0" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-text-muted">{tr(language, "No changes on this day.", "当天没有变动。")}</p>
            )}
          </div>
        </ShiftPanel>
      </div>

      <ShiftLegend masters={shiftMasters} language={language} />

      {confirmReset && (
        <ConfirmDialog
          title={tr(language, `Clear ${monthName}?`, `清空${monthName}？`)}
          message={tr(
            language,
            "All of your manual entries for this month will be deleted. Rotation days stay unchanged.",
            "本月所有手动设置将被删除，轮班安排保持不变。",
          )}
          confirmLabel={tr(language, "Clear month", "清空本月")}
          busy={saving}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            void resetUnfixed().finally(() => setConfirmReset(false));
          }}
        />
      )}
    </div>
  );
}

function ShiftManagementView() {
  const { t } = useLang();
  const { success: toastSuccess, error: toastError } = useToast();
  const {
    canManageOrganizationShift,
    canManageOrganizationShiftRotation,
    canManageOrganizationShiftTemplate,
    canGenerateOrganizationShift,
    canGenerateCurrentOrganizationShift,
    canEditCurrentOrganizationShiftSchedule,
    canExportOrganizationShift,
    canSendOrganizationShiftReminder,
    canUseOrganizationShiftCalendarSelf,
  } = useRoleAccess();
  const language: OrganizationLanguage = t.safety.management === "安全管理" ? "cn" : "en";

  const [requestedTab, setActiveTab] = useState<ActiveTab>("overview");
  const tabAccess: Partial<Record<ActiveTab, boolean>> = {
    rotation: canManageOrganizationShiftRotation,
    template: canManageOrganizationShiftTemplate,
    master: canManageOrganizationShift,
  };
  const activeTab: ActiveTab = tabAccess[requestedTab] === false ? "overview" : requestedTab;
  const [teamFilter, setTeamFilter] = useState<"all" | "rotation" | "fixed">("all");
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [disableTarget, setDisableTarget] = useState<ShiftMaster | null>(null);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested && (TAB_KEYS as readonly string[]).includes(requested)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read the tab from the URL after hydration
      setActiveTab(requested as ActiveTab);
    }
  }, []);
  const [organizationEmployees, setOrganizationEmployees] = useState<OrganizationEmployee[]>([]);
  const [allOrganizationEmployees, setAllOrganizationEmployees] = useState<OrganizationEmployee[]>([]);
  const [shiftAssignments, setShiftAssignments] = useState<Record<string, ShiftAssignment>>({});
  const [shiftMasters, setShiftMasters] = useState<ShiftMaster[]>([]);
  const [personalOffDays, setPersonalOffDays] = useState<PersonalOffDay[]>([]);
  const [rotationRules, setRotationRules] = useState<RotationRule[]>([]);
  const [rotationDbMembers, setRotationDbMembers] = useState<RotationMemberApiRow[]>([]);
  const [templateSaved, setTemplateSaved] = useState<Record<string, Record<number, string>>>({});
  const [templateDraft, setTemplateDraft] = useState<Record<string, Record<number, string>>>({});
  const [templateSaving, setTemplateSaving] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [loadingShiftData, setLoadingShiftData] = useState(true);
  const [employeeLoadError, setEmployeeLoadError] = useState<string | null>(null);
  const [shiftDataError, setShiftDataError] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [showGenerateSuccess, setShowGenerateSuccess] = useState(false);
  const [generateDiffModal, setGenerateDiffModal] = useState<{
    monthLabel: string;
    diffs: {
      employeeNo: string;
      nameEn: string | null;
      nameCn: string | null;
      date: string;
      from: string;
      to: string;
    }[];
  } | null>(null);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderSending, setReminderSending] = useState(false);
  const [reminderPreview, setReminderPreview] = useState<{
    targetMonth: string;
    missingCount: number;
    missingEmployees: { employee_no: string; name_en: string | null; name_cn: string | null }[];
    message: string;
  } | null>(null);
  const [savingEmployee, setSavingEmployee] = useState<string | null>(null);
  const [currentLoginEmployeeNo, setCurrentLoginEmployeeNo] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [pairSelections, setPairSelections] = useState<Record<string, PairSelection>>({
    PAIR_A: { first: "", second: "" },
    PAIR_B: { first: "", second: "" },
  });
  const [savingPairs, setSavingPairs] = useState(false);

  const [masterModalOpen, setMasterModalOpen] = useState(false);
  const [editingMaster, setEditingMaster] = useState<ShiftMaster | null>(null);
  const [masterSaving, setMasterSaving] = useState(false);
  const [masterError, setMasterError] = useState<string | null>(null);
  const [masterForm, setMasterForm] = useState({
    shift_code: "",
    shift_name_en: "",
    shift_name_cn: "",
    start_time: "08:00",
    end_time: "17:00",
    paid_hours: "8",
    break_minutes: "60",
    ot_start_time: "17:45",
    shift_category: "REGULAR",
    effective_from: "2027-01-01",
  });

  async function reloadShiftMasters() {
    try {
      const payload = await fetchJson<{
        success?: boolean;
        data?: ShiftMaster[];
      }>(`${API_BASE}/master?includeInactive=1`);
      setShiftMasters(payload.data ?? []);
    } catch (error) {
      console.error("Failed to load shift masters", error);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadShiftMasters() {
      try {
        const payload = await fetchJson<{
          success?: boolean;
          data?: ShiftMaster[];
        }>(`${API_BASE}/master?includeInactive=1`);
        if (!cancelled) {
          setShiftMasters(payload.data ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load shift masters", error);
        }
      }
    }
    void loadShiftMasters();
    return () => {
      cancelled = true;
    };
  }, []);

  function openAddMaster() {
    setEditingMaster(null);
    setMasterError(null);
    setMasterForm({
      shift_code: "",
      shift_name_en: "",
      shift_name_cn: "",
      start_time: "08:00",
      end_time: "17:00",
      paid_hours: "8",
      break_minutes: "60",
      ot_start_time: "17:45",
      shift_category: "REGULAR",
      effective_from: "2027-01-01",
    });
    setMasterModalOpen(true);
  }

  function openEditMaster(shift: ShiftMaster) {
    setEditingMaster(shift);
    setMasterError(null);
    setMasterForm({
      shift_code: shift.shift_code,
      shift_name_en: shift.shift_name_en ?? "",
      shift_name_cn: shift.shift_name_cn ?? "",
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
      paid_hours: String(shift.paid_hours ?? 8),
      break_minutes: String(shift.break_minutes ?? 0),
      ot_start_time: shift.ot_start_time ? shift.ot_start_time.slice(0, 5) : "",
      shift_category: shift.shift_category || "REGULAR",
      effective_from: shift.effective_from ? String(shift.effective_from).slice(0, 10) : "2027-01-01",
    });
    setMasterModalOpen(true);
  }

  async function handleSaveMaster(event: React.FormEvent) {
    event.preventDefault();
    setMasterSaving(true);
    setMasterError(null);
    try {
      const response = await fetch(`${API_BASE}/master`, {
        method: editingMaster ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingMaster ? { id: editingMaster.id } : { shift_code: masterForm.shift_code }),
          shift_name_en: masterForm.shift_name_en,
          shift_name_cn: masterForm.shift_name_cn || null,
          start_time: masterForm.start_time,
          end_time: masterForm.end_time,
          paid_hours: Number(masterForm.paid_hours),
          break_minutes: Number(masterForm.break_minutes || 0),
          ot_start_time: masterForm.ot_start_time || null,
          shift_category: masterForm.shift_category,
          effective_from: masterForm.effective_from || null,
        }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setMasterError(payload.error || "Failed to save shift master.");
        return;
      }
      setMasterModalOpen(false);
      await reloadShiftMasters();
    } catch (error) {
      setMasterError(error instanceof Error ? error.message : "Failed to save shift master.");
    } finally {
      setMasterSaving(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadFixedTemplates() {
      try {
        const payload = await fetchJson<{ success?: boolean; data?: FixedTemplateRow[] }>(
          `${API_BASE}/template`,
        );
        if (cancelled) return;
        const map: Record<string, Record<number, string>> = {};
        for (const row of payload.data ?? []) {
          map[row.employee_no] = { ...(map[row.employee_no] ?? {}), [Number(row.weekday)]: row.shift_code };
        }
        setTemplateSaved(map);
        setTemplateDraft(map);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load fixed templates", error);
        }
      }
    }
    void loadFixedTemplates();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fixed employees are the ones not in an active rotation (same rule as generate).
  const rotatingEmployeeNos = new Set(
    rotationDbMembers.filter((member) => toBoolean(member.is_active)).map((member) => member.employee_no),
  );
  const fixedEmployees = organizationEmployees.filter(
    (employee) => !rotatingEmployeeNos.has(employee.employee_no),
  );

  function setTemplateDay(employeeNo: string, weekday: number, code: string) {
    setTemplateDraft((prev) => ({
      ...prev,
      [employeeNo]: { ...(prev[employeeNo] ?? {}), [weekday]: code },
    }));
  }

  async function handleSaveFixedTemplate(employeeNo: string): Promise<boolean> {
    const draft = templateDraft[employeeNo] ?? {};
    const days = Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => [String(weekday), draft[weekday] || null]),
    );
    try {
      const response = await fetch(`${API_BASE}/template`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employee_no: employeeNo, days }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setTemplateError(payload.error || "Failed to save template.");
        return false;
      }
      setTemplateSaved((prev) => ({ ...prev, [employeeNo]: { ...draft } }));
      return true;
    } catch (error) {
      setTemplateError(error instanceof Error ? error.message : "Failed to save template.");
      return false;
    }
  }

  async function handleToggleMasterActive(shift: ShiftMaster) {
    const nextActive = !toBoolean(shift.is_active);
    try {
      const response = await fetch(`${API_BASE}/master`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: shift.id,
          is_active: nextActive ? 1 : 0,
        }),
      });
      if (response.ok) {
        await reloadShiftMasters();
      }
    } catch (error) {
      console.error("Failed to toggle shift master status", error);
    }
  }

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const monthName = currentDate.toLocaleString(language === "cn" ? "zh-CN" : "en-US", {
    month: "long",
    year: "numeric",
  });

  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const selectedMonth = month + 1;
  const isCurrentMonth = year === todayYear && selectedMonth === todayMonth;
  const isFutureMonth =
    year > todayYear ||
    (year === todayYear && selectedMonth > todayMonth);
  // Future months: anyone with organization.shift.generate.
  // Current month: additionally requires organization.shift.generate.current
  // (server writes only from tomorrow onward in that case).
  const canGenerateThisMonth =
    isFutureMonth ||
    (isCurrentMonth && canGenerateCurrentOrganizationShift);
  const canGenerate =
    canGenerateOrganizationShift && canGenerateThisMonth && !authLoading;

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentLoginUser() {
      setAuthLoading(true);

      try {
        const payload = await fetchJson<CurrentLoginResponse>("/api/auth/me");
        if (cancelled) return;

        const employeeNo = payload.account?.employeeNo ?? null;
        setCurrentLoginEmployeeNo(employeeNo ? String(employeeNo) : null);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load current login account", error);
          setCurrentLoginEmployeeNo(null);
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    }

    void loadCurrentLoginUser();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadEmployees() {
      setLoadingEmployees(true);
      setEmployeeLoadError(null);

      try {
        const payload = await fetchJson<OrganizationEmployeeResponse>(
          "/api/organization/employees?limit=100",
        );

        if (cancelled) return;

        const allEmployees = (payload.data ?? []).filter(
          (employee) =>
            employee.employee_no !== "SUPERADMIN" &&
            Boolean(employee.employee_no),
        );

        const activeEmployees = allEmployees.filter(
          (employee) =>
            employee.employment_status === "Active" &&
            (employee.include_in_schedule === undefined ||
              employee.include_in_schedule === null ||
              employee.include_in_schedule === true ||
              employee.include_in_schedule === 1 ||
              employee.include_in_schedule === "1"),
        );

        setAllOrganizationEmployees(allEmployees);
        setOrganizationEmployees(activeEmployees);
      } catch (error) {
        if (!cancelled) {
          console.error("loadOrganizationEmployees failed", error);
          setEmployeeLoadError(
            error instanceof Error ? error.message : "Failed to load organization employees.",
          );
        }
      } finally {
        if (!cancelled) setLoadingEmployees(false);
      }
    }

    void loadEmployees();
    return () => {
      cancelled = true;
    };
  }, [currentLoginEmployeeNo]);

  async function loadShiftData(employees: OrganizationEmployee[]) {
    setLoadingShiftData(true);
    setShiftDataError(null);

    try {
      const [assignmentPayload, offDayPayload, rotationPayload] = await Promise.all([
        fetchJson<unknown>(`${API_BASE}/assignments`),
        fetchJson<unknown>(`${API_BASE}/off-days`),
        fetchJson<unknown>(`${API_BASE}/rotation`),
      ]);

      const assignmentData =
        assignmentPayload &&
        typeof assignmentPayload === "object" &&
        "data" in assignmentPayload &&
        Array.isArray((assignmentPayload as { data?: unknown }).data)
          ? ((assignmentPayload as { data: AssignmentApiRow[] }).data ?? [])
          : [];

      const offDayData =
        offDayPayload &&
        typeof offDayPayload === "object" &&
        "data" in offDayPayload &&
        Array.isArray((offDayPayload as { data?: unknown }).data)
          ? ((offDayPayload as { data: OffDayApiRow[] }).data ?? [])
          : [];

      const rotationData =
        rotationPayload &&
        typeof rotationPayload === "object" &&
        "data" in rotationPayload &&
        rotationPayload.data &&
        typeof rotationPayload.data === "object"
          ? (rotationPayload.data as {
              rules?: RotationRule[];
              members?: RotationMemberApiRow[];
            })
          : { rules: [], members: [] };

      const assignmentMap: Record<string, ShiftAssignment> = {};
      for (const row of assignmentData) {
        assignmentMap[row.employee_no] = {
          shift: row.shift_code,
          excluded: toBoolean(row.is_excluded),
        };
      }

      setShiftAssignments(assignmentMap);

      const offDays = offDayData.map<PersonalOffDay>((row) => ({
        id: String(row.id),
        employeeId: row.employee_no,
        date: String(row.off_date).slice(0, 10),
        fixed: toBoolean(row.is_fixed),
        databaseId: row.id,
      }));
      setPersonalOffDays(offDays);

      const rules = Array.isArray(rotationData.rules)
        ? rotationData.rules
        : [];
      const members = Array.isArray(rotationData.members)
        ? rotationData.members
        : [];

      setRotationRules(rules);
      setRotationDbMembers(members);

      // Do not trust stale rotation_members blindly.
      // The current assignment table is authoritative for Fixed vs Rotation.
      // This prevents a previously saved Fixed employee from remaining in a pair.
      setPairSelections(
        buildValidPairSelections(employees, assignmentMap, members),
      );
    } catch (error) {
      console.error("loadShiftData failed", error);
      setShiftDataError(
        error instanceof Error
          ? error.message
          : "Failed to load Shift Management data.",
      );
    } finally {
      setLoadingShiftData(false);
    }
  }

  useEffect(() => {
    if (!loadingEmployees && organizationEmployees.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load shift data after the roster is ready
      void loadShiftData(organizationEmployees);
    }
  }, [loadingEmployees, organizationEmployees]);

  const rotationMembers = useMemo(() => {
    return organizationEmployees.map((employee) =>
      mapOrganizationEmployee(employee, shiftAssignments[employee.employee_no]),
    );
  }, [organizationEmployees, shiftAssignments]);

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          rotationMembers
            .map((member) => member.department)
            .filter((department) => department && department !== "—"),
        ),
      ).sort(),
    [rotationMembers],
  );

  const filteredMembers = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return rotationMembers.filter((member) => {
      const matchesSearch =
        !searchValue ||
        member.name.toLowerCase().includes(searchValue) ||
        Boolean(member.nameCn?.toLowerCase().includes(searchValue)) ||
        member.employeeId.toLowerCase().includes(searchValue);
      const matchesDepartment = departmentFilter === "all" || member.department === departmentFilter;
      const matchesShift = shiftFilter === "all" || member.shift === shiftFilter;
      return matchesSearch && matchesDepartment && matchesShift;
    });
  }, [rotationMembers, search, departmentFilter, shiftFilter]);

  function updatePairSelection(
    group: "PAIR_A" | "PAIR_B",
    key: "first" | "second",
    value: string,
  ) {
    setPairSelections((current) => ({
      ...current,
      [group]: {
        ...current[group],
        [key]: value,
      },
    }));
  }

  async function saveRotationPairs(): Promise<boolean> {
  const currentSelections = {
    PAIR_A: {
      first: String(pairSelections.PAIR_A.first ?? "").trim(),
      second: String(pairSelections.PAIR_A.second ?? "").trim(),
    },
    PAIR_B: {
      first: String(pairSelections.PAIR_B.first ?? "").trim(),
      second: String(pairSelections.PAIR_B.second ?? "").trim(),
    },
  };

  console.log(
    "[ROTATION SAVE] current selections:",
    currentSelections,
  );

  const selected = [
    currentSelections.PAIR_A.first,
    currentSelections.PAIR_A.second,
    currentSelections.PAIR_B.first,
    currentSelections.PAIR_B.second,
  ].filter(Boolean);

  if (selected.length !== 4 || new Set(selected).size !== 4) {
    setShiftDataError(text("pairValidation", language));
    return false;
  }

  const rule = rotationRules[0];

  if (!rule) {
    setShiftDataError("No active rotation rule was found.");
    return false;
  }

  const toMemberPayload = (
    employeeNo: string,
    rotationOrder: number,
  ) => {
    const employee = organizationEmployees.find(
      (item) => item.employee_no === employeeNo,
    );

    const assignment = shiftAssignments[employeeNo];

    return {
      employeeOrganizationId: employee?.id ?? null,
      employeeNo,
      initialShift: assignment?.shift ?? null,
      rotationOrder,
    };
  };

  const members = [
    toMemberPayload(currentSelections.PAIR_A.first, 1),
    toMemberPayload(currentSelections.PAIR_A.second, 2),
    toMemberPayload(currentSelections.PAIR_B.first, 1),
    toMemberPayload(currentSelections.PAIR_B.second, 2),
  ];

  console.log(
    "[ROTATION SAVE] payload members:",
    members,
  );

  if (
    members.some(
      (member) =>
        !member.employeeOrganizationId ||
        !member.initialShift,
    )
  ) {
    setShiftDataError(
      "All selected rotation employees must have a D/S or N/S assignment before saving pairs.",
    );
    return false;
  }

  const selectedAssignments = members.map(
    (member) => shiftAssignments[member.employeeNo],
  );

  if (
    selectedAssignments.some(
      (assignment) =>
        !assignment || assignment.excluded,
    )
  ) {
    setShiftDataError(
      "Fixed employees cannot be used in a rotation pair.",
    );
    return false;
  }

  const pairAShifts = [
    shiftAssignments[currentSelections.PAIR_A.first]?.shift,
    shiftAssignments[currentSelections.PAIR_A.second]?.shift,
  ];

  const pairBShifts = [
    shiftAssignments[currentSelections.PAIR_B.first]?.shift,
    shiftAssignments[currentSelections.PAIR_B.second]?.shift,
  ];

  const isOneDayOneNight = (
    shifts: Array<ShiftCode | null | undefined>,
  ) =>
    shifts.length === 2 &&
    shifts.includes("D/S") &&
    shifts.includes("N/S");

  if (
    !isOneDayOneNight(pairAShifts) ||
    !isOneDayOneNight(pairBShifts)
  ) {
    setShiftDataError(
      "Each rotation pair must contain exactly one D/S employee and one N/S employee.",
    );
    return false;
  }

  setSavingPairs(true);
  setShiftDataError(null);

  try {
    const payload = {
      ruleId: Number(rule.id),
      pairs: [
        {
          pairGroup: "PAIR_A" as const,
          rotationDay: rule.first_rotation_day,
          members: members.slice(0, 2),
        },
        {
          pairGroup: "PAIR_B" as const,
          rotationDay: rule.second_rotation_day,
          members: members.slice(2, 4),
        },
      ],
    };

    console.log(
      "[ROTATION SAVE] FINAL POST:",
      payload,
    );

    await fetchJson(`${API_BASE}/rotation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    await loadShiftData(organizationEmployees);

    return true;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to save rotation pairs.";
    toastError(message);

    setShiftDataError(message);

    return false;
  } finally {
    setSavingPairs(false);
  }
}

  async function updateShiftAssignment(employeeId: string, patch: Partial<ShiftAssignment>) {
    const member = rotationMembers.find((item) => item.employeeId === employeeId);
    const current = shiftAssignments[employeeId] ??
      (member?.shift ? { shift: member.shift, excluded: member.excluded } : null);

    const nextShift = patch.shift ?? current?.shift ?? null;
    if (!nextShift) {
      setShiftDataError("Select D/S or N/S before saving the employee assignment.");
      return;
    }

    const nextAssignment: ShiftAssignment = {
      shift: nextShift,
      excluded: patch.excluded ?? current?.excluded ?? false,
    };

    setSavingEmployee(employeeId);
    setShiftDataError(null);

    try {
      await fetchJson(`${API_BASE}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeNo: employeeId,
          shift: nextAssignment.shift,
          excluded: nextAssignment.excluded,
        }),
      });

      setShiftAssignments((currentAssignments) => ({
        ...currentAssignments,
        [employeeId]: nextAssignment,
      }));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save shift assignment.";
      toastError(message);
      setShiftDataError(message);
    } finally {
      setSavingEmployee(null);
    }
  }

  type GeneratedScheduleApiRow = {
    employee_no: string;
    schedule_date: string;
    schedule_type: ScheduleType;
    shift_code: ShiftCode | null;
  };

  const [generatedScheduleRows, setGeneratedScheduleRows] = useState<GeneratedScheduleApiRow[]>([]);
  const [loadingGeneratedSchedule, setLoadingGeneratedSchedule] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  async function loadGeneratedSchedules(force = false) {
    if (
      !force &&
      (loadingEmployees || loadingShiftData || organizationEmployees.length === 0)
    ) {
      return;
    }

    if (organizationEmployees.length === 0) return;

    setLoadingGeneratedSchedule(true);

    try {
      const payload = await fetchJson<{
        success?: boolean;
        year?: number;
        month?: number;
        data?: GeneratedScheduleApiRow[];
      }>(
        `${API_BASE}/schedules?year=${year}&month=${month + 1}&_=${Date.now()}`,
      );

      const freshRows = Array.isArray(payload.data) ? payload.data : [];

      setGeneratedScheduleRows(freshRows);
    } catch (error) {
      console.error("Failed to load generated schedules", error);
      setGeneratedScheduleRows([]);
    } finally {
      setLoadingGeneratedSchedule(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload generated schedules for the selected month
    void loadGeneratedSchedules();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keep the existing schedule refresh timing
  }, [year, month, organizationEmployees.length, loadingEmployees, loadingShiftData]);

  async function exportScheduleExcel() {
    if (
      exportingExcel ||
      loadingEmployees ||
      loadingShiftData ||
      organizationEmployees.length === 0
    ) {
      return;
    }

    setExportingExcel(true);
    setShiftDataError(null);

    try {
      const response = await fetch(
        `${API_BASE}/export?year=${year}&month=${month + 1}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type") ?? "";
        const raw = await response.text();

        if (contentType.includes("application/json")) {
          try {
            const payload = JSON.parse(raw) as { error?: unknown };
            throw new Error(
              String(payload.error ?? "Failed to export schedule."),
            );
          } catch (parseError) {
            if (parseError instanceof Error) {
              throw parseError;
            }
            throw new Error("Failed to export schedule.");
          }
        }

        throw new Error(
          `Export failed with status ${response.status}.`,
        );
      }

      const blob = await response.blob();

      const disposition =
        response.headers.get("content-disposition") ?? "";

      let filename = `Emp. Shift_IT_${year}_${pad(month + 1)}.xlsx`;

      const filenameMatch = disposition.match(
        /filename\*?=(?:UTF-8'')?[\"']?([^\"';]+)[\"']?/i,
      );

      if (filenameMatch?.[1]) {
        try {
          filename = decodeURIComponent(filenameMatch[1]);
        } catch {
          filename = filenameMatch[1];
        }
      }

      const blobUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = blobUrl;
      anchor.download = filename;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to export schedule.";
      toastError(message);
      setShiftDataError(message);
    } finally {
      setExportingExcel(false);
    }
  }

  async function generateSchedule() {
    if (loadingEmployees || loadingShiftData || loadingGeneratedSchedule || authLoading) return;

    if (!canGenerateOrganizationShift) {
      setShiftDataError(text("supervisorOnly", language));
      return;
    }

    if (!canGenerateThisMonth) {
      setShiftDataError(text("monthLocked", language));
      return;
    }

    setShiftDataError(null);

    if (canManageOrganizationShiftRotation) {
      const rotationSaved = await saveRotationPairs();
      if (!rotationSaved) return;
    }

    try {
      const genPayload = await fetchJson<{
        generatedDiffs?: {
          employeeNo: string;
          nameEn: string | null;
          nameCn: string | null;
          date: string;
          from: string;
          to: string;
        }[];
      }>(`${API_BASE}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month: month + 1 }),
      });

      await loadGeneratedSchedules(true);
      setActiveTab("schedule");
      setGenerateDiffModal({
        monthLabel: monthName,
        diffs: genPayload.generatedDiffs ?? [],
      });

      setShowGenerateSuccess(true);
      window.setTimeout(() => {
        setShowGenerateSuccess(false);
      }, 3000);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to generate schedule.";
      toastError(message);
      setShiftDataError(message);
    }
  }

  async function openWeComReminderModal() {
    setReminderModalOpen(true);
    setReminderLoading(true);
    setReminderPreview(null);
    try {
      const payload = await fetchJson<{
        targetMonth: string;
        missingCount: number;
        missingEmployees: { employee_no: string; name_en: string | null; name_cn: string | null }[];
        message: string;
      }>(`${API_BASE}/calendar-reminder?year=${year}&month=${month + 1}`);
      setReminderPreview(payload);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to load WeCom reminder preview.");
    } finally {
      setReminderLoading(false);
    }
  }

  async function handleSendWeComReminder() {
    if (reminderSending) return;
    setReminderSending(true);
    try {
      await fetchJson(`${API_BASE}/calendar-reminder?year=${year}&month=${month + 1}`, {
        method: "POST",
      });
      toastSuccess(
        language === "cn" ? "已发送企业微信提醒。" : "WeCom reminder sent.",
      );
      setReminderModalOpen(false);
    } catch (error) {
      toastError(error instanceof Error ? error.message : "Failed to send WeCom reminder.");
    } finally {
      setReminderSending(false);
    }
  }

  const scheduleMap = useMemo(() => {
    const byEmployee: Record<string, ScheduleType[]> = {};

    for (const row of generatedScheduleRows) {
      if (!byEmployee[row.employee_no]) {
        byEmployee[row.employee_no] = Array.from(
          { length: daysInMonth },
          () => "OFF" as ScheduleType,
        );
      }

      const day = Number(String(row.schedule_date).slice(8, 10));
      if (day >= 1 && day <= daysInMonth) {
        byEmployee[row.employee_no][day - 1] = row.schedule_type;
      }
    }

    return byEmployee;
  }, [generatedScheduleRows, daysInMonth]);

  const scheduleRows: ScheduleRow[] = useMemo(() => {
    const activeRows: ScheduleRow[] = rotationMembers.map((member) => ({
      employeeId: member.employeeId,
      name: member.name,
      nameCn: member.nameCn,
      department: member.department,
      departmentCn: member.departmentCn,
      fixed: member.excluded ? true : undefined,
      schedule:
        scheduleMap[member.employeeId] ??
        Array.from({ length: daysInMonth }, () => "OFF" as ScheduleType),
    }));

    if (isFutureMonth) return activeRows;

    const activeIds = new Set(activeRows.map((row) => row.employeeId));
    const historicalRows: ScheduleRow[] = allOrganizationEmployees
      .filter(
        (employee) =>
          !activeIds.has(employee.employee_no) &&
          Boolean(scheduleMap[employee.employee_no]),
      )
      .map((employee) => ({
        employeeId: employee.employee_no,
        name: employee.name_en || employee.name_cn || employee.employee_no,
        nameCn: employee.name_cn || employee.name_en || employee.employee_no,
        department: employee.division_name_en || employee.division_name_cn || "Unassigned",
        departmentCn: employee.division_name_cn || employee.division_name_en || "未分配",
        schedule: scheduleMap[employee.employee_no],
      }));

    return [...activeRows, ...historicalRows];
  }, [rotationMembers, allOrganizationEmployees, scheduleMap, daysInMonth, isFutureMonth]);

  const [scheduleHolidays, setScheduleHolidays] = useState<Map<string, { nameEn: string; nameCn: string }>>(new Map());
  const [showRestHighlight, setShowRestHighlight] = useState(true);
  const [showRotationHighlight, setShowRotationHighlight] = useState(true);
  const [highlightPrefsReady, setHighlightPrefsReady] = useState(false);

  useEffect(() => {
    const prefs = readScheduleHighlightPrefs();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate schedule highlight toggles from localStorage
    setShowRestHighlight(prefs.rest);
    setShowRotationHighlight(prefs.rotation);
    setHighlightPrefsReady(true);
  }, []);

  useEffect(() => {
    if (!highlightPrefsReady) return;
    try {
      window.localStorage.setItem(
        SCHEDULE_HIGHLIGHT_STORAGE_KEY,
        JSON.stringify({ rest: showRestHighlight, rotation: showRotationHighlight }),
      );
    } catch {
      // Private browsing or blocked storage.
    }
  }, [highlightPrefsReady, showRestHighlight, showRotationHighlight]);

  useEffect(() => {
    if (activeTab !== "schedule") return;
    let cancelled = false;
    fetchJson<{ data?: Array<{ holiday_date: string; name_en: string | null; name_cn: string | null }> }>(
      `${API_BASE}/holidays?year=${year}&month=${month + 1}`,
    )
      .then((payload) => {
        if (cancelled) return;
        setScheduleHolidays(
          new Map(
            (payload.data ?? []).map((row) => [
              String(row.holiday_date).slice(0, 10),
              { nameEn: row.name_en ?? "", nameCn: row.name_cn ?? "" },
            ]),
          ),
        );
      })
      .catch((error) => {
        if (!cancelled) console.error("Failed to load schedule holidays", error);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, year, month]);

  const allTabGroups: { key: string; label?: string; tabs: { key: ActiveTab; label: string }[] }[] = [
    {
      key: "daily",
      tabs: [
        { key: "overview", label: text("overview", language) },
        { key: "schedule", label: text("schedule", language) },
        { key: "calendar", label: tr(language, "My Calendar", "我的日历") },
      ],
    },
    {
      key: "setup",
      label: tr(language, "Setup", "设置"),
      tabs: [
        { key: "rotation", label: tr(language, "Team & Rotation", "团队与轮班") },
        { key: "template", label: tr(language, "Fixed Template", "固定班模板") },
        { key: "master", label: tr(language, "Shift Types", "班次类型") },
        { key: "holidays", label: tr(language, "Holidays", "节假日") },
      ],
    },
  ];
  const tabGroups = allTabGroups.map((group) => ({
    ...group,
    tabs: group.tabs.filter((tab) => tabAccess[tab.key] !== false),
  }));

  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const loadingTeam = loadingEmployees || loadingShiftData;
  const memberName = (member: { name: string; nameCn?: string }) =>
    language === "cn" ? member.nameCn || member.name : member.name;
  const memberDivision = (member: { department: string; departmentCn?: string }) =>
    language === "cn" ? member.departmentCn || member.department : member.department;
  const rotationRule = rotationRules[0];
  const pairDay = (group: "PAIR_A" | "PAIR_B") =>
    group === "PAIR_A" ? rotationRule?.first_rotation_day : rotationRule?.second_rotation_day;
  const pairOf = (employeeNo: string) => {
    const saved = rotationDbMembers.find((member) => member.employee_no === employeeNo && toBoolean(member.is_active));
    if (saved?.pair_group === "PAIR_A") return text("pairA", language);
    if (saved?.pair_group === "PAIR_B") return text("pairB", language);
    return text("rotation", language);
  };

  const rotatingTeam = rotationMembers.filter((member) => !member.excluded);
  const fixedTeam = rotationMembers.filter((member) => member.excluded);
  const pairedIds = new Set(
    (["PAIR_A", "PAIR_B"] as const).flatMap((group) => [pairSelections[group].first, pairSelections[group].second]),
  );
  const unpairedTeam = rotatingTeam.filter((member) => !pairedIds.has(member.employeeId));

  const rotationDays = [rotationRule?.first_rotation_day, rotationRule?.second_rotation_day]
    .map(Number)
    .filter((day) => day > 0)
    .sort((a, b) => a - b);
  const upcomingDay = rotationDays.find((day) => day > today.getDate());
  const nextRotation = rotationDays.length
    ? new Date(today.getFullYear(), today.getMonth() + (upcomingDay ? 0 : 1), upcomingDay ?? rotationDays[0])
    : null;

  const hasTemplate = (employeeNo: string) =>
    TEMPLATE_WEEKDAYS.some((weekday) => Boolean(templateSaved[employeeNo]?.[weekday]));
  const templateChanges = fixedEmployees
    .map((employee) => {
      const draft = templateDraft[employee.employee_no] ?? {};
      const saved = templateSaved[employee.employee_no] ?? {};
      return {
        employeeNo: employee.employee_no,
        count: TEMPLATE_WEEKDAYS.filter((weekday) => (draft[weekday] ?? "") !== (saved[weekday] ?? "")).length,
      };
    })
    .filter((item) => item.count > 0);
  const templateChangeCount = templateChanges.reduce((sum, item) => sum + item.count, 0);

  async function saveAllTemplates() {
    setTemplateSaving(true);
    setTemplateError(null);
    let failed = false;
    for (const { employeeNo } of templateChanges) {
      if (!(await handleSaveFixedTemplate(employeeNo))) failed = true;
    }
    setTemplateSaving(false);
    if (!failed) toastSuccess(tr(language, "Fixed templates saved.", "固定班模板已保存。"));
  }

  const teamRows = rotationMembers.filter(
    (member) => teamFilter === "all" || (teamFilter === "fixed") === member.excluded,
  );
  const activeMasters = shiftMasters.filter((master) => toBoolean(master.is_active));

  const visibleScheduleRows = scheduleRows.filter((row) =>
    filteredMembers.some((member) => member.employeeId === row.employeeId),
  );
  const hasScheduleFilters = Boolean(search) || departmentFilter !== "all" || shiftFilter !== "all";
  const canEditSchedule = isCurrentMonth && canEditCurrentOrganizationShiftSchedule;
  const isRotationWindow = (day: number) => day <= 3 || (day >= 15 && day <= 17);
  const weekdayLabels = language === "cn"
    ? ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const generateTitle = authLoading
    ? text("loading", language)
    : !canGenerateThisMonth
      ? text("monthLocked", language)
      : text("generate", language);

  const memberChip = (member: RotationMember) => {
    const kind = shiftKind(member.shift);
    return kind ? (
      <ShiftChip kind={kind} language={language} title={member.shift ?? undefined} className="shrink-0" />
    ) : (
      <span className="shrink-0 text-xs text-text-muted">{member.shift ?? tr(language, "Not assigned", "未分配")}</span>
    );
  };

  return (
    <OrganizationGate allow={(access) => access.canViewOrganizationShift}>
    <AppShell title={text("title", language)}>
      <div className="shift-management-page min-h-full space-y-5 p-4 text-text md:p-6">
        <header className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold text-text">{text("title", language)}</h1>
            <p className="mt-1 text-[13px] text-text-muted">
              {tr(language, "Plan shifts, rotation, and days off for the team.", "管理团队的班次、轮班和休息安排。")}
            </p>
          </div>
          <div
            role="tablist"
            aria-label={text("title", language)}
            className="flex flex-wrap items-center gap-x-4 border-b border-border"
          >
            {tabGroups.map((group, index) => (
              <div
                key={group.key}
                className={`flex flex-wrap items-center gap-1 ${index ? "xl:border-l xl:border-border xl:pl-4" : ""}`}
              >
                {group.label ? <span className="mr-1 text-xs font-medium text-text-muted">{group.label}</span> : null}
                {group.tabs.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.key)}
                      className={`-mb-px cursor-pointer whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 ${
                        active ? "border-accent font-semibold text-accent" : "border-transparent font-medium text-text-muted hover:text-text"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </header>

        {(employeeLoadError || shiftDataError) && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-[13px] text-danger">
            <span>{employeeLoadError || shiftDataError}</span>
            {!employeeLoadError ? (
              <button type="button" aria-label={tr(language, "Dismiss", "关闭")} onClick={() => setShiftDataError(null)} className="cursor-pointer">
                <X size={15} />
              </button>
            ) : null}
          </div>
        )}

        {activeTab === "overview" && (
          <div className="space-y-5">
            <SectionHeader
              title={tr(language, "Team at a glance", "团队概览")}
              description={tr(language, "Who is on which shift and how rotation works this month.", "查看员工班次和本月轮班安排。")}
              actions={
                <>
                  {canManageOrganizationShiftRotation && (
                    <button type="button" onClick={() => setActiveTab("rotation")} className={secondaryButton}>
                      {tr(language, "Manage team", "管理团队")}
                    </button>
                  )}
                  <button type="button" onClick={() => setActiveTab("schedule")} className={primaryButton}>
                    {tr(language, "Open schedule", "查看排班")}
                  </button>
                </>
              }
            />

            {loadingTeam ? (
              <SkeletonKpiGrid count={4} />
            ) : rotationMembers.length === 0 ? (
              <ShiftPanel className="p-6 text-center text-[13px] text-text-muted">{text("noData", language)}</ShiftPanel>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
                  {[
                    { label: text("employees", language), value: String(rotationMembers.length) },
                    { label: tr(language, "On rotation", "轮班员工"), value: String(rotatingTeam.length) },
                    { label: tr(language, "Fixed schedule", "固定班员工"), value: String(fixedTeam.length) },
                    {
                      label: tr(language, "Next rotation", "下次换班"),
                      value: nextRotation
                        ? nextRotation.toLocaleDateString(language === "cn" ? "zh-CN" : "en-GB", { day: "numeric", month: "short" })
                        : "—",
                    },
                  ].map((item) => (
                    <div key={item.label} className="bg-surface px-4 py-3.5">
                      <dt className="text-xs font-medium text-text-muted">{item.label}</dt>
                      <dd className="mt-1 text-xl font-semibold text-text">{item.value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <div className="space-y-5">
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-text">{tr(language, "Rotation pairs", "轮班配对")}</h3>
                      {(["PAIR_A", "PAIR_B"] as const).map((group) => {
                        const members = [pairSelections[group].first, pairSelections[group].second]
                          .map((id) => rotationMembers.find((member) => member.employeeId === id))
                          .filter((member): member is RotationMember => Boolean(member));
                        return (
                          <ShiftPanel key={group} className="p-4">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <p className="text-[13px] font-semibold text-text">
                                {group === "PAIR_A" ? text("pairA", language) : text("pairB", language)}
                              </p>
                              <p className="text-xs text-text-muted">
                                {tr(language, `Rotates on day ${pairDay(group) ?? "—"}`, `每月 ${pairDay(group) ?? "—"} 日换班`)}
                              </p>
                            </div>
                            {members.length ? (
                              <div className="grid gap-3 sm:grid-cols-2">
                                {members.map((member) => (
                                  <div key={member.employeeId} className="flex items-center justify-between gap-3 rounded-lg bg-surface-hover px-3 py-2.5">
                                    <div className="min-w-0">
                                      <p className="truncate text-[13px] font-medium text-text">{memberName(member)}</p>
                                      <p className="text-xs text-text-muted">{member.employeeId}</p>
                                    </div>
                                    {memberChip(member)}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[13px] text-text-muted">{tr(language, "No pair configured.", "尚未配置配对。")}</p>
                            )}
                          </ShiftPanel>
                        );
                      })}
                      {unpairedTeam.length > 0 && (
                        <ShiftPanel className="p-4">
                          <p className="mb-3 text-[13px] font-semibold text-text">{tr(language, "Not in a pair", "未配对")}</p>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {unpairedTeam.map((member) => (
                              <div key={member.employeeId} className="flex items-center justify-between gap-3 rounded-lg bg-surface-hover px-3 py-2.5">
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-text">{memberName(member)}</p>
                                  <p className="text-xs text-text-muted">{member.employeeId}</p>
                                </div>
                                {memberChip(member)}
                              </div>
                            ))}
                          </div>
                        </ShiftPanel>
                      )}
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-text">{tr(language, "Monthly rotation cycle", "每月轮班周期")}</h3>
                      <ShiftPanel className="p-4">
                        <RotationTimeline rule={rotationRule} language={language} />
                      </ShiftPanel>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-text">{tr(language, "Fixed schedule", "固定班")}</h3>
                      {canManageOrganizationShiftTemplate && (
                        <button type="button" onClick={() => setActiveTab("template")} className="cursor-pointer text-[13px] font-medium text-accent hover:underline">
                          {tr(language, "Edit templates", "编辑模板")}
                        </button>
                      )}
                    </div>
                    <ShiftPanel>
                      {fixedTeam.length ? (
                        <ul className="divide-y divide-border-subtle">
                          {fixedTeam.map((member) => (
                            <li key={member.employeeId} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-text">{memberName(member)}</p>
                                <p className="text-xs text-text-muted">
                                  {member.employeeId} ·{" "}
                                  {hasTemplate(member.employeeId)
                                    ? tr(language, "Weekly template", "每周模板")
                                    : tr(language, "Default shift", "默认班次")}
                                </p>
                              </div>
                              {memberChip(member)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="p-4 text-[13px] text-text-muted">{text("noData", language)}</p>
                      )}
                    </ShiftPanel>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "template" && (
          <div className="space-y-4">
            <SectionHeader
              title={tr(language, "Weekly pattern for fixed employees", "固定班员工每周模板")}
              description={tr(
                language,
                "A chosen shift replaces the generated one. Auto keeps the generated shift.",
                "已选择的班次会替换生成结果，自动则沿用生成结果。",
              )}
              actions={
                canManageOrganizationShiftTemplate ? (
                  <>
                    {templateChangeCount > 0 && (
                      <button
                        type="button"
                        disabled={templateSaving}
                        onClick={() => {
                          setTemplateDraft(templateSaved);
                          setTemplateError(null);
                        }}
                        className={ghostButton}
                      >
                        {tr(language, "Discard", "放弃")}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!templateChangeCount || templateSaving}
                      onClick={() => void saveAllTemplates()}
                      className={primaryButton}
                    >
                      {templateSaving
                        ? tr(language, "Saving...", "保存中...")
                        : `${tr(language, "Save changes", "保存更改")}${templateChangeCount ? ` (${templateChangeCount})` : ""}`}
                    </button>
                  </>
                ) : null
              }
            />

            {templateError && (
              <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-[13px] text-danger">
                {templateError}
              </p>
            )}

            <ShiftPanel className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead className="border-b border-border bg-surface-hover">
                  <tr>
                    <th className={thClass}>{text("employee", language)}</th>
                    {TEMPLATE_WEEKDAYS.map((weekday) => (
                      <th key={weekday} className="px-2 py-2.5 text-left text-xs font-semibold text-text-muted">
                        {weekdayLabels[weekday]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {fixedEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={TEMPLATE_WEEKDAYS.length + 1} className="px-4 py-10 text-center text-[13px] text-text-muted">
                        {loadingTeam ? text("loading", language) : text("noData", language)}
                      </td>
                    </tr>
                  ) : (
                    fixedEmployees.map((employee) => {
                      const draft = templateDraft[employee.employee_no] ?? {};
                      const saved = templateSaved[employee.employee_no] ?? {};
                      const name =
                        language === "cn"
                          ? employee.name_cn || employee.name_en || employee.employee_no
                          : employee.name_en || employee.name_cn || employee.employee_no;
                      return (
                        <tr key={employee.employee_no}>
                          <td className="px-4 py-2.5">
                            <p className="whitespace-nowrap text-[13px] font-medium text-text">{name}</p>
                            <p className="text-xs text-text-muted">{employee.employee_no}</p>
                          </td>
                          {TEMPLATE_WEEKDAYS.map((weekday) => {
                            const value = draft[weekday] ?? "";
                            const kind = shiftKind(value);
                            const changed = value !== (saved[weekday] ?? "");
                            return (
                              <td key={weekday} className="px-2 py-2.5">
                                <select
                                  value={value}
                                  aria-label={`${name} ${weekdayLabels[weekday]}`}
                                  disabled={!canManageOrganizationShiftTemplate || templateSaving}
                                  onChange={(event) => setTemplateDay(employee.employee_no, weekday, event.target.value)}
                                  className={`h-8 w-full min-w-20 cursor-pointer rounded-md border px-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60 [&>option]:bg-surface [&>option]:text-text ${
                                    kind ? `font-semibold ${shiftToneClass(kind)}` : "bg-transparent text-text-muted"
                                  } ${changed ? "border-accent ring-1 ring-accent" : kind === "OFF" ? "" : "border-border"}`}
                                >
                                  <option value="">
                                    {weekday === 0 ? `${shiftLabel("OFF", language)}*` : tr(language, "Auto", "自动")}
                                  </option>
                                  {TEMPLATE_CODES.map((code) => (
                                    <option key={code} value={code}>
                                      {shiftLabel(code, language)}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </ShiftPanel>

            <p className="text-xs text-text-muted">
              {tr(language, "* Sunday defaults to OFF when left empty.", "* 周日留空时默认为休息。")}
            </p>
            <ShiftLegend masters={shiftMasters} language={language} />
          </div>
        )}

        {activeTab === "master" && (
          <div className="space-y-4">
            <SectionHeader
              title={tr(language, "Shift types", "班次类型")}
              description={tr(language, "Working hours, paid time, and overtime start for each shift.", "设置各班次的工作时间、计薪工时和加班起算时间。")}
              actions={
                canManageOrganizationShift ? (
                  <button type="button" onClick={openAddMaster} className={primaryButton}>
                    <Plus size={15} />
                    {tr(language, "Add shift", "新增班次")}
                  </button>
                ) : null
              }
            />

            <ShiftPanel className="overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead className="border-b border-border bg-surface-hover">
                  <tr>
                    <th className={thClass}>{tr(language, "Shift", "班次")}</th>
                    <th className={thClass}>{text("time", language)}</th>
                    <th className={`${thClass.replace("text-left", "text-right")}`}>{tr(language, "Paid", "计薪")}</th>
                    <th className={`${thClass.replace("text-left", "text-right")}`}>{tr(language, "Break", "休息")}</th>
                    <th className={thClass}>{tr(language, "OT starts", "加班起算")}</th>
                    <th className={thClass}>{tr(language, "Effective", "生效日期")}</th>
                    <th className={thClass}>{text("status", language)}</th>
                    {canManageOrganizationShift && (
                      <th className={thClass}>
                        <span className="sr-only">{text("action", language)}</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {shiftMasters.length === 0 ? (
                    <tr>
                      <td colSpan={canManageOrganizationShift ? 8 : 7} className="px-4 py-10 text-center text-[13px] text-text-muted">
                        {text("noData", language)}
                      </td>
                    </tr>
                  ) : (
                    shiftMasters.map((shift) => {
                      const active = toBoolean(shift.is_active);
                      const kind = shiftKind(shift.shift_code);
                      const effective = shift.effective_from ? String(shift.effective_from).slice(0, 10) : "";
                      const scheduled = active && Boolean(effective) && effective > todayKey;
                      return (
                        <tr key={shift.id} className={`hover:bg-surface-hover/60 ${active ? "" : "opacity-60"}`}>
                          <td className={tdClass}>
                            <div className="flex items-center gap-2.5">
                              {kind ? (
                                <ShiftChip kind={kind} language={language} label={shift.shift_code} className="w-11" />
                              ) : (
                                <span className="inline-flex h-6 w-11 items-center justify-center rounded-md bg-surface-hover text-[11px] font-semibold text-text">
                                  {shift.shift_code}
                                </span>
                              )}
                              <span className="font-medium">{masterName(shift, language)}</span>
                            </div>
                          </td>
                          <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{masterTime(shift)}</td>
                          <td className={`${tdClass} text-right tabular-nums`}>
                            {shift.paid_hours != null ? `${Number(shift.paid_hours)} h` : "—"}
                          </td>
                          <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>
                            {shift.break_minutes == null
                              ? "—"
                              : Number(shift.break_minutes) === 0
                                ? tr(language, "None", "无")
                                : `${shift.break_minutes} min`}
                          </td>
                          <td className={`${tdClass} tabular-nums`}>{shift.ot_start_time ? shift.ot_start_time.slice(0, 5) : "—"}</td>
                          <td className={`${tdClass} whitespace-nowrap`}>
                            {effective
                              ? new Date(`${effective}T00:00:00`).toLocaleDateString(language === "cn" ? "zh-CN" : "en-GB", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : tr(language, "Always", "长期")}
                          </td>
                          <td className={tdClass}>
                            <span className="inline-flex items-center gap-2 whitespace-nowrap">
                              <span className={`size-2 rounded-full ${!active ? "bg-text-dim" : scheduled ? "bg-accent" : "bg-success"}`} />
                              {!active
                                ? text("inactive", language)
                                : scheduled
                                  ? tr(language, "Scheduled", "待生效")
                                  : text("active", language)}
                            </span>
                          </td>
                          {canManageOrganizationShift && (
                            <td className="px-4 py-2 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button type="button" onClick={() => openEditMaster(shift)} className={rowButton}>
                                  {text("edit", language)}
                                </button>
                                <ActionMenu
                                  label={tr(language, `More actions for ${shift.shift_code}`, `${shift.shift_code} 更多操作`)}
                                  items={[
                                    active
                                      ? { label: tr(language, "Disable shift", "停用班次"), danger: true, onSelect: () => setDisableTarget(shift) }
                                      : { label: tr(language, "Enable shift", "启用班次"), onSelect: () => void handleToggleMasterActive(shift) },
                                  ]}
                                />
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </ShiftPanel>

            {masterModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
                <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-xl border border-border bg-surface p-5 shadow-xl">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-[15px] font-semibold text-text">
                      {editingMaster
                        ? (language === "cn" ? `编辑班次 ${editingMaster.shift_code}` : `Edit Shift ${editingMaster.shift_code}`)
                        : (language === "cn" ? "新增班次" : "Add Shift")}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setMasterModalOpen(false)}
                      aria-label={tr(language, "Close", "关闭")}
                      className="cursor-pointer text-sm text-text-muted hover:text-text"
                    >
                      ✕
                    </button>
                  </div>

                  {masterError && (
                    <div className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger">
                      {masterError}
                    </div>
                  )}

                  <form onSubmit={handleSaveMaster} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Code", "代码")}</span>
                        <input
                          type="text"
                          required
                          disabled={Boolean(editingMaster)}
                          value={masterForm.shift_code}
                          onChange={(e) => setMasterForm({ ...masterForm, shift_code: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Category", "类别")}</span>
                        <select
                          value={masterForm.shift_category}
                          disabled={Boolean(editingMaster)}
                          onChange={(e) => setMasterForm({ ...masterForm, shift_category: e.target.value })}
                          className={`${fieldClass} w-full`}
                        >
                          <option value="REGULAR">REGULAR</option>
                          <option value="ROTATION">ROTATION</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Name (EN)", "名称 (英文)")}</span>
                        <input
                          type="text"
                          required
                          value={masterForm.shift_name_en}
                          onChange={(e) => setMasterForm({ ...masterForm, shift_name_en: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Name (CN)", "名称 (中文)")}</span>
                        <input
                          type="text"
                          value={masterForm.shift_name_cn}
                          onChange={(e) => setMasterForm({ ...masterForm, shift_name_cn: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Start", "开始")}</span>
                        <input
                          type="time"
                          required
                          value={masterForm.start_time}
                          onChange={(e) => setMasterForm({ ...masterForm, start_time: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "End", "结束")}</span>
                        <input
                          type="time"
                          required
                          value={masterForm.end_time}
                          onChange={(e) => setMasterForm({ ...masterForm, end_time: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "OT Start", "加班起算")}</span>
                        <input
                          type="time"
                          value={masterForm.ot_start_time}
                          onChange={(e) => setMasterForm({ ...masterForm, ot_start_time: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Paid Hours", "计薪工时")}</span>
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          max="24"
                          required
                          value={masterForm.paid_hours}
                          onChange={(e) => setMasterForm({ ...masterForm, paid_hours: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Break (min)", "休息 (分钟)")}</span>
                        <input
                          type="number"
                          step="5"
                          min="0"
                          max="480"
                          required
                          value={masterForm.break_minutes}
                          onChange={(e) => setMasterForm({ ...masterForm, break_minutes: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block font-semibold text-text-muted">{tr(language, "Effective From", "生效日期")}</span>
                        <input
                          type="date"
                          value={masterForm.effective_from}
                          onChange={(e) => setMasterForm({ ...masterForm, effective_from: e.target.value })}
                          className={`${fieldClass} w-full`}
                        />
                      </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setMasterModalOpen(false)}
                        className={secondaryButton}
                      >
                        {language === "cn" ? "取消" : "Cancel"}
                      </button>
                      <button
                        type="submit"
                        disabled={masterSaving}
                        className={primaryButton}
                      >
                        {masterSaving
                          ? (language === "cn" ? "保存中..." : "Saving...")
                          : (language === "cn" ? "保存" : "Save")}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "rotation" && (
          <div className="space-y-8">
            <div className="space-y-4">
              <SectionHeader
                title={tr(language, "Team members", "团队成员")}
                description={tr(
                  language,
                  "Set each employee's shift and whether they rotate. Changes save automatically.",
                  "设置每位员工的班次及是否轮班，更改会自动保存。",
                )}
                actions={
                  <Segmented
                    label={tr(language, "Filter members", "筛选成员")}
                    value={teamFilter}
                    onChange={setTeamFilter}
                    options={[
                      { value: "all", label: `${tr(language, "All", "全部")} ${rotationMembers.length}` },
                      { value: "rotation", label: `${text("rotation", language)} ${rotatingTeam.length}` },
                      { value: "fixed", label: `${text("fixed", language)} ${fixedTeam.length}` },
                    ]}
                  />
                }
              />
              <ShiftPanel className="overflow-x-auto">
                <table className="w-full min-w-[760px]">
                  <thead className="border-b border-border bg-surface-hover">
                    <tr>
                      <th className={thClass}>{text("employee", language)}</th>
                      <th className={thClass}>{text("department", language)}</th>
                      <th className={thClass}>{tr(language, "Shift", "班次")}</th>
                      <th className={thClass}>{tr(language, "Schedule type", "排班类型")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {teamRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-[13px] text-text-muted">
                          {loadingTeam ? text("loading", language) : text("noData", language)}
                        </td>
                      </tr>
                    ) : (
                      teamRows.map((member) => {
                        const kind = shiftKind(member.shift);
                        const disabled = savingEmployee === member.employeeId || !canManageOrganizationShiftRotation;
                        return (
                          <tr key={member.id} className="hover:bg-surface-hover/60">
                            <td className="px-4 py-2.5">
                              <p className="text-[13px] font-medium text-text">{memberName(member)}</p>
                              <p className="text-xs text-text-muted">{member.employeeId}</p>
                            </td>
                            <td className="px-4 py-2.5 text-[13px] text-text-muted">{memberDivision(member)}</td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2.5">
                                {kind ? <ShiftDot kind={kind} /> : <span className="size-2 shrink-0 rounded-full border border-text-dim" />}
                                <select
                                  value={member.shift ?? ""}
                                  aria-label={tr(language, `Shift for ${member.name}`, `${memberName(member)} 的班次`)}
                                  onChange={(event) =>
                                    void updateShiftAssignment(member.employeeId, {
                                      shift: event.target.value as ShiftCode,
                                    })
                                  }
                                  disabled={disabled}
                                  className={`${fieldClass} w-64 cursor-pointer`}
                                >
                                  <option value="">{tr(language, "Not assigned", "未分配")}</option>
                                  {activeMasters.map((master) => (
                                    <option key={master.id} value={master.shift_code}>
                                      {master.shift_code} · {masterName(master, language)} ({masterTime(master)})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <Segmented
                                label={tr(language, `Schedule type for ${member.name}`, `${memberName(member)} 的排班类型`)}
                                value={member.excluded ? "fixed" : "rotation"}
                                disabled={disabled}
                                onChange={(value) => void updateShiftAssignment(member.employeeId, { excluded: value === "fixed" })}
                                options={[
                                  { value: "fixed", label: text("fixed", language) },
                                  { value: "rotation", label: text("rotation", language) },
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </ShiftPanel>
            </div>

            <div className="space-y-4">
              <SectionHeader
                title={tr(language, "Rotation pairs", "轮班配对")}
                description={tr(
                  language,
                  "Each pair has one Day and one Night employee. Only rotation employees can be paired.",
                  "每组包含 1 名白班和 1 名夜班员工，仅轮班员工可配对。",
                )}
                actions={
                  canManageOrganizationShiftRotation ? (
                    <button
                      type="button"
                      onClick={() =>
                        void saveRotationPairs().then((saved) => {
                          if (saved) toastSuccess(text("rotationPairsSaved", language));
                        })
                      }
                      disabled={savingPairs || authLoading || loadingTeam}
                      className={primaryButton}
                    >
                      {savingPairs ? tr(language, "Saving...", "保存中...") : tr(language, "Save pairs", "保存配对")}
                    </button>
                  ) : null
                }
              />
              <div className="grid gap-4 lg:grid-cols-2">
                {(["PAIR_A", "PAIR_B"] as const).map((group) => {
                  const selection = pairSelections[group];
                  const otherGroup = group === "PAIR_A" ? pairSelections.PAIR_B : pairSelections.PAIR_A;
                  const optionsFor = (slot: "first" | "second", currentValue: string) =>
                    rotationMembers
                      .filter((member) => !member.excluded && Boolean(member.shift))
                      .filter((member) => (slot === "first" ? member.shift === "D/S" : member.shift === "N/S"))
                      .filter((member) => {
                        const selectedElsewhere = [
                          otherGroup.first,
                          otherGroup.second,
                          slot === "first" ? selection.second : selection.first,
                        ].filter(Boolean);
                        return member.employeeId === currentValue || !selectedElsewhere.includes(member.employeeId);
                      });

                  return (
                    <ShiftPanel key={group} className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-text">
                          {group === "PAIR_A" ? text("pairA", language) : text("pairB", language)}
                        </p>
                        <p className="text-xs text-text-muted">
                          {tr(language, `Rotates on day ${pairDay(group) ?? "—"}`, `每月 ${pairDay(group) ?? "—"} 日换班`)}
                        </p>
                      </div>
                      {(["first", "second"] as const).map((slot) => {
                        const kind: ShiftKind = slot === "first" ? "D" : "N";
                        return (
                          <label key={slot} className="flex items-center gap-3">
                            <ShiftChip kind={kind} language={language} className="w-14 shrink-0" />
                            <select
                              value={selection[slot]}
                              aria-label={`${group === "PAIR_A" ? text("pairA", language) : text("pairB", language)} ${shiftLabel(kind, language)}`}
                              onChange={(event) => updatePairSelection(group, slot, event.target.value)}
                              disabled={savingPairs || loadingTeam || !canManageOrganizationShiftRotation}
                              className={`${fieldClass} min-w-0 flex-1 cursor-pointer`}
                            >
                              <option value="">{text("selectEmployee", language)}</option>
                              {optionsFor(slot, selection[slot]).map((member) => (
                                <option key={member.employeeId} value={member.employeeId}>
                                  {memberName(member)} · {member.employeeId}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </ShiftPanel>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold text-text">
                {tr(language, "Rotation rule", "轮班规则")} · {text("semiMonthly", language)}
              </h2>
              <ShiftPanel className="p-4">
                <RotationTimeline rule={rotationRule} language={language} />
              </ShiftPanel>
            </div>
          </div>
        )}

        {activeTab === "schedule" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <MonthNav
                label={monthName}
                language={language}
                onPrev={() => setCurrentDate(new Date(year, month - 1, 1))}
                onNext={() => setCurrentDate(new Date(year, month + 1, 1))}
                onToday={() => setCurrentDate(new Date())}
              />
              <div className="flex flex-wrap items-center gap-2">
                {(canEditSchedule || canSendOrganizationShiftReminder) && (
                  <ActionMenu
                    label={tr(language, "More", "更多")}
                    trigger={
                      <>
                        {tr(language, "More", "更多")}
                        <ChevronDown size={14} />
                      </>
                    }
                    items={[
                      ...(canEditSchedule
                        ? [
                            {
                              label: tr(language, "Edit schedule", "编辑当月排班"),
                              icon: <Pencil size={14} />,
                              href: "/organization/shift/edit-current",
                            },
                          ]
                        : []),
                      ...(canSendOrganizationShiftReminder
                        ? [
                            {
                              label: tr(language, "Send WeCom reminder", "发送企微提醒"),
                              icon: <Bell size={14} />,
                              onSelect: () => void openWeComReminderModal(),
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
                {canExportOrganizationShift && (
                  <button
                    type="button"
                    onClick={() => void exportScheduleExcel()}
                    disabled={exportingExcel || loadingTeam || organizationEmployees.length === 0}
                    className={secondaryButton}
                  >
                    <Download size={14} />
                    {exportingExcel ? text("loading", language) : text("exportExcel", language)}
                  </button>
                )}
                {canGenerateOrganizationShift && (
                  <span title={generateTitle} className="inline-flex">
                    <button
                      type="button"
                      onClick={() => setConfirmGenerate(true)}
                      disabled={!canGenerate || loadingGeneratedSchedule || savingPairs}
                      className={primaryButton}
                    >
                      <RefreshCw size={14} />
                      {text("generate", language)}
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={text("search", language)}
                  aria-label={text("search", language)}
                  className={`${fieldClass.replace("px-3", "pl-9 pr-3")} w-full`}
                />
              </div>
              <select
                value={departmentFilter}
                aria-label={text("department", language)}
                onChange={(event) => setDepartmentFilter(event.target.value)}
                className={`${fieldClass} cursor-pointer`}
              >
                <option value="all">{text("allDepartments", language)}</option>
                {departments.map((department) => (
                  <option key={department} value={department}>
                    {language === "cn"
                      ? rotationMembers.find((member) => member.department === department)?.departmentCn || department
                      : department}
                  </option>
                ))}
              </select>
              <select
                value={shiftFilter}
                aria-label={tr(language, "Shift", "班次")}
                onChange={(event) => setShiftFilter(event.target.value)}
                className={`${fieldClass} cursor-pointer`}
              >
                <option value="all">{text("allShifts", language)}</option>
                <option value="D/S">D/S · {text("dayShift", language)}</option>
                <option value="N/S">N/S · {text("nightShift", language)}</option>
              </select>
              {hasScheduleFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setDepartmentFilter("all");
                    setShiftFilter("all");
                  }}
                  className={ghostButton}
                >
                  {tr(language, "Clear filters", "清除筛选")}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <ShiftLegend masters={shiftMasters} language={language} />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={showRotationHighlight}
                  onClick={() => setShowRotationHighlight((value) => !value)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    showRotationHighlight
                      ? "border-lime-700/35 bg-lime-400/20 text-text [[data-theme=dark]_&]:border-lime-300/40 [[data-theme=dark]_&]:bg-lime-400/15"
                      : "border-border bg-surface text-text-muted hover:bg-surface-hover hover:text-text"
                  }`}
                >
                  <span
                    className={`size-3 rounded-sm ring-1 ${
                      showRotationHighlight
                        ? "bg-lime-400/45 ring-lime-700/40 [[data-theme=dark]_&]:bg-lime-400/40 [[data-theme=dark]_&]:ring-lime-300/50"
                        : "bg-transparent ring-border"
                    }`}
                  />
                  {tr(language, "Rotation window", "换班期")}
                </button>
                <button
                  type="button"
                  aria-pressed={showRestHighlight}
                  onClick={() => setShowRestHighlight((value) => !value)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    showRestHighlight
                      ? "border-danger/35 bg-danger/10 text-text [[data-theme=dark]_&]:bg-danger/15"
                      : "border-border bg-surface text-text-muted hover:bg-surface-hover hover:text-text"
                  }`}
                >
                  <span
                    className={`size-3 rounded-sm ring-1 ${
                      showRestHighlight
                        ? "bg-danger/20 ring-danger/50 [[data-theme=dark]_&]:bg-danger/30"
                        : "bg-transparent ring-border"
                    }`}
                  />
                  {tr(language, "Sunday / holiday", "周日 / 节假日")}
                </button>
              </div>
            </div>

            <ShiftPanel className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-max min-w-full border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-20 w-60 min-w-60 border-b border-r border-border bg-surface-hover px-4 py-2.5 text-left text-xs font-semibold text-text-muted">
                        {text("employee", language)}
                      </th>
                      {Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => {
                        const key = dateKey(year, month, day);
                        const isToday = key === todayKey;
                        const holiday = scheduleHolidays.get(key);
                        const weekdayIndex = new Date(year, month, day).getDay();
                        const inRotation = showRotationHighlight && isRotationWindow(day);
                        const restDay = showRestHighlight && (Boolean(holiday) || weekdayIndex === 0) && !inRotation;
                        const holidayLabel = holiday
                          ? language === "cn" ? holiday.nameCn || holiday.nameEn : holiday.nameEn || holiday.nameCn
                          : undefined;
                        const headerTone = inRotation
                          ? "border-lime-600 bg-lime-400/45 text-lime-900 [[data-theme=dark]_&]:border-lime-300 [[data-theme=dark]_&]:bg-lime-400/40 [[data-theme=dark]_&]:text-lime-100"
                          : restDay
                            ? "border-border bg-danger/20 [[data-theme=dark]_&]:bg-danger/30"
                            : "border-border bg-surface-hover";
                        const dateTone = isToday
                          ? "bg-accent text-white"
                          : inRotation
                            ? "text-lime-900 [[data-theme=dark]_&]:text-lime-100"
                            : restDay
                              ? "text-danger"
                              : "text-text";
                        const weekTone = inRotation
                          ? "text-lime-900 [[data-theme=dark]_&]:text-lime-100"
                          : restDay
                            ? "text-danger"
                            : weekdayIndex === 0
                              ? "text-text"
                              : "text-text-muted";
                        return (
                          <th
                            key={day}
                            title={
                              inRotation && holidayLabel
                                ? `${tr(language, "Rotation window", "换班期")} · ${holidayLabel}`
                                : holidayLabel ?? (inRotation ? tr(language, "Rotation window", "换班期") : undefined)
                            }
                            className={`min-w-14 border-b-2 px-1 py-2 text-center ${headerTone}`}
                          >
                            <span
                              className={`mx-auto flex h-6 min-w-6 w-fit items-center justify-center rounded-full px-1 text-xs font-semibold ${dateTone}`}
                            >
                              {day}
                            </span>
                            <span className={`block text-[11px] font-medium ${weekTone}`}>
                              {weekdayLabels[weekdayIndex]}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {loadingTeam ? (
                      Array.from({ length: 6 }, (_, rowIndex) => (
                        <tr key={rowIndex}>
                          <td className="px-4 py-3">
                            <Skeleton className="h-3 w-28" />
                          </td>
                          {Array.from({ length: Math.min(daysInMonth, 14) }, (_, cellIndex) => (
                            <td key={cellIndex} className="px-2 py-3">
                              <Skeleton className="h-3 w-8" />
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : visibleScheduleRows.length === 0 ? (
                      <tr>
                        <td colSpan={daysInMonth + 1} className="px-4 py-10 text-[13px] text-text-muted">
                          <span className="sticky left-4">
                            {hasScheduleFilters
                              ? tr(language, "No employee matches these filters.", "没有符合筛选条件的员工。")
                              : text("noData", language)}
                          </span>
                        </td>
                      </tr>
                    ) : (
                      visibleScheduleRows.map((row) => (
                        <tr key={row.employeeId} className="group">
                          <td className="sticky left-0 z-10 w-60 min-w-60 max-w-60 border-b border-r border-border-subtle bg-surface px-4 py-2 group-hover:bg-surface-hover">
                            <div className="flex items-center gap-2">
                              <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-text" title={memberName(row)}>
                                {memberName(row)}
                              </p>
                              <span className="shrink-0 rounded bg-surface-hover px-1.5 text-[11px] font-medium text-text-muted">
                                {row.fixed ? text("fixed", language) : pairOf(row.employeeId)}
                              </span>
                            </div>
                            <p className="truncate text-xs text-text-muted" title={`${row.employeeId} · ${memberDivision(row)}`}>
                              {row.employeeId} · {memberDivision(row)}
                            </p>
                          </td>
                          {row.schedule.map((value, index) => {
                            const day = index + 1;
                            const key = dateKey(year, month, day);
                            const kind = shiftKind(value) ?? "OFF";
                            const inRotation = showRotationHighlight && isRotationWindow(day);
                            const restDay =
                              showRestHighlight &&
                              (scheduleHolidays.has(key) || new Date(year, month, day).getDay() === 0) &&
                              !inRotation;
                            const columnTone = inRotation
                              ? "bg-lime-400/30 [[data-theme=dark]_&]:bg-lime-400/28"
                              : restDay
                                ? "bg-danger/15 [[data-theme=dark]_&]:bg-danger/20"
                                : key === todayKey
                                  ? "bg-accent-soft"
                                  : "group-hover:bg-surface-hover";
                            return (
                              <td
                                key={key}
                                className={`border-b border-border-subtle px-1 py-1.5 text-center ${columnTone}`}
                              >
                                <ShiftChip
                                  kind={kind}
                                  language={language}
                                  title={`${memberName(row)} · ${key} · ${shiftLabel(kind, language)} (${shiftDetail(shiftMasters, kind, language)})`}
                                  className="w-full"
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </ShiftPanel>
          </div>
        )}

        {activeTab === "calendar" && (
          <MyOffCalendar
            language={language}
            organizationEmployees={organizationEmployees}
            shiftMasters={shiftMasters}
            personalOffDays={personalOffDays}
            currentEmployeeId={currentLoginEmployeeNo}
            authLoading={authLoading}
            onPersonalOffDaysChange={setPersonalOffDays}
            onScheduleChanged={() => void loadGeneratedSchedules(true)}
            canEdit={canUseOrganizationShiftCalendarSelf}
            isFixedEmployee={
              Boolean(currentLoginEmployeeNo) &&
              !rotatingEmployeeNos.has(currentLoginEmployeeNo ?? "")
            }
          />
        )}

        {activeTab === "holidays" && <HolidaysPanel />}
      </div>

      {confirmGenerate && (
        <ConfirmDialog
          title={tr(language, `Generate ${monthName} schedule?`, `生成${monthName}排班？`)}
          message={
            isCurrentMonth
              ? tr(language, "Shifts from tomorrow onward will be recalculated from the current rules.", "从明天起的班次将按当前规则重新计算。")
              : tr(language, "Shifts for this month will be calculated from the current rules.", "本月班次将按当前规则计算。")
          }
          confirmLabel={text("generate", language)}
          confirmTone="accent"
          onCancel={() => setConfirmGenerate(false)}
          onConfirm={() => {
            setConfirmGenerate(false);
            void generateSchedule();
          }}
        />
      )}

      {disableTarget && (
        <ConfirmDialog
          title={tr(language, `Disable shift ${disableTarget.shift_code}?`, `停用班次 ${disableTarget.shift_code}？`)}
          message={tr(language, "This shift will no longer be available for new assignments.", "停用后该班次将不能再分配给员工。")}
          confirmLabel={tr(language, "Disable", "停用")}
          onCancel={() => setDisableTarget(null)}
          onConfirm={() => {
            const target = disableTarget;
            setDisableTarget(null);
            void handleToggleMasterActive(target);
          }}
        />
      )}
      {typeof document !== "undefined" && showGenerateSuccess
  ? createPortal(
      <div
        className="pointer-events-none fixed inset-0 z-[9999]"
        role="status"
        aria-live="polite"
      >
        <div className="pointer-events-auto fixed right-5 top-5 flex w-[min(420px,calc(100vw-2rem))] items-start gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3.5 shadow-[0_14px_40px_rgba(15,23,42,0.18)] ring-1 ring-black/5">
          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            ✓
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold !text-slate-900">
              {text("generateSuccess", language)}
            </p>

            <p className="mt-0.5 text-[11px] font-semibold !text-slate-700">
              {language === "cn"
                ? "本月排班已成功生成并加载。"
                : "The schedule has been generated and loaded."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowGenerateSuccess(false)}
            aria-label="Close"
            className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            ×
          </button>
        </div>
      </div>,
      document.body,
    )
  : null}
      {typeof document !== "undefined" && generateDiffModal
        ? createPortal(
            <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-2xl rounded-2xl border border-border bg-surface p-5 text-text shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {language === "cn" ? "生成变更明细" : "Generate Changes"} ·{" "}
                    {generateDiffModal.monthLabel} ({generateDiffModal.diffs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGenerateDiffModal(null)}
                    className="rounded-md px-2 py-1 text-xs text-text-dim hover:bg-surface-hover hover:text-text"
                  >
                    ✕
                  </button>
                </div>
                {generateDiffModal.diffs.length === 0 ? (
                  <p className="mt-4 text-xs text-text-muted">
                    {language === "cn"
                      ? "本次生成没有任何排班变动。"
                      : "No schedule cells changed in this generate run."}
                  </p>
                ) : (
                  <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-surface-hover text-text-muted">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">
                            {language === "cn" ? "员工" : "Employee"}
                          </th>
                          <th className="px-3 py-2 text-left font-semibold">
                            {language === "cn" ? "日期" : "Date"}
                          </th>
                          <th className="px-3 py-2 text-left font-semibold">
                            {language === "cn" ? "变更" : "Change"}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {generateDiffModal.diffs.map((item) => (
                          <tr
                            key={`${item.employeeNo}|${item.date}`}
                            className="border-t border-border-subtle"
                          >
                            <td className="px-3 py-1.5">
                              {language === "cn"
                                ? item.nameCn || item.nameEn || item.employeeNo
                                : item.nameEn || item.nameCn || item.employeeNo}{" "}
                              <span className="text-text-dim">({item.employeeNo})</span>
                            </td>
                            <td className="px-3 py-1.5">{item.date}</td>
                            <td className="px-3 py-1.5 font-semibold">
                              {item.from} → {item.to}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setGenerateDiffModal(null)}
                    className={primaryButton}
                  >
                    {language === "cn" ? "关闭" : "Close"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {typeof document !== "undefined" && reminderModalOpen
        ? createPortal(
            <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-5 text-text shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {language === "cn" ? "企业微信日历填写提醒" : "WeCom Calendar Reminder"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setReminderModalOpen(false)}
                    className="rounded-md px-2 py-1 text-xs text-text-dim hover:bg-surface-hover hover:text-text"
                  >
                    ✕
                  </button>
                </div>
                {reminderLoading ? (
                  <p className="mt-4 text-xs text-text-muted">
                    {language === "cn" ? "加载预览中..." : "Loading preview..."}
                  </p>
                ) : reminderPreview ? (
                  <div className="mt-3 space-y-3 text-xs">
                    <p className="text-text-muted">
                      {language === "cn"
                        ? `目标月份：${reminderPreview.targetMonth} · 未填写人数：${reminderPreview.missingCount}`
                        : `Target month: ${reminderPreview.targetMonth} · Missing: ${reminderPreview.missingCount} employee(s)`}
                    </p>
                    <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-hover p-3 text-[11px] text-text">
                      {reminderPreview.message}
                    </pre>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-text-muted">
                    {language === "cn" ? "无法加载预览。" : "Could not load preview."}
                  </p>
                )}
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReminderModalOpen(false)}
                    disabled={reminderSending}
                    className={secondaryButton}
                  >
                    {language === "cn" ? "取消" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendWeComReminder()}
                    disabled={reminderLoading || reminderSending || !reminderPreview}
                    className={primaryButton}
                  >
                    {reminderSending
                      ? language === "cn"
                        ? "发送中..."
                        : "Sending..."
                      : language === "cn"
                        ? "发送到企业微信"
                        : "Send to WeCom"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </AppShell>
    </OrganizationGate>
  );
}

export default function ShiftManagementPage() {
  return <ShiftManagementView />;
}
