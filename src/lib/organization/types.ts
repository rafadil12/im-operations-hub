export type OrganizationEmployeeRow = {
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  division_name_en: string | null;
  position_id: number | null;
  position_name_en: string | null;
  position_name_cn?: string | null;
  position_level?: number | null;
  employment_status: string | null;
  is_manager?: boolean | number | string | null;
  user_id?: number | null;
  manager_id?: number | null;
  include_in_schedule?: boolean | number | string | null;
  include_in_attendance?: boolean | number | string | null;
  show_in_org_chart?: boolean | number | string | null;
  show_in_directory?: boolean | number | string | null;
};

export type OrganizationAttendanceRow = {
  employee_no: string;
  attendance_date: string;
  attendance_value: string;
};

export type OrganizationDepartmentSummary = {
  department: string;
  employees: number;
  present: number;
  leave: number;
  mc: number;
  upl: number;
  absent: number;
  attendanceRate: number;
};

export type OrganizationChartNode = {
  id: string;
  parentId: string | null;
  nameEn: string;
  nameCn: string;
  roleEn: string;
  roleCn: string;
  kind: "person" | "division";
  division?: string | null;
  isLead?: boolean;
};

export type OrganizationChart = {
  company: string;
  nodes: OrganizationChartNode[];
};

export type OrganizationOverviewMetrics = {
  totalPersonel: number;
  presentCount: number;
  absentCount: number;
  onLeaveCount: number;
  attendanceRate: number;
  orgChart: OrganizationChart;
  departmentPerformance: OrganizationDepartmentSummary[];
};
