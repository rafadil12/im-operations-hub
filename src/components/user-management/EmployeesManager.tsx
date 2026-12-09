"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { handleGuestForbiddenResponse } from "@/lib/apiClient";
import { useGuestWriteGuard } from "@/hooks/useGuestWriteGuard";
import { useLang } from "@/lib/i18n";

/* =========================================================
   TYPES
========================================================= */

type OrganizationLanguage = "en" | "cn";

type EmployeeStatus =
  | "Active"
  | "On Leave"
  | "Inactive"
  | "Resigned";

type EmploymentType =
  | "Permanent"
  | "Contract"
  | "Probation"
  | "Intern"
  | "Outsource";

type Employee = {
  id: number;

  employeeId: string;

  name: string;

  nameCn: string;

  department: string;

  departmentCn: string;

  position: string;

  positionCn: string;

  positionId: number | null;

  manager: string;

  managerCn: string;

  managerId: number | null;

  location: string;

  employmentType: EmploymentType;

  joinDate: string;

  status: EmployeeStatus;

  includeInSchedule: boolean;

  includeInAttendance: boolean;

  showInOrgChart: boolean;

  showInDirectory: boolean;

  hasOrganization: boolean;
};

type Position = {
  id: number;

  name_en: string;

  name_cn: string | null;

  division_id: number | null;

  division_name_en: string | null;

  division_name_cn: string | null;
};

type ApiEmployee = {
  id: number;

  employee_no: string;

  name_en: string | null;

  name_cn: string | null;

  division_id: number | null;

  division_name_en: string | null;

  division_name_cn: string | null;

  position_id: number | null;

  position_name_en: string | null;

  position_name_cn: string | null;

  manager_id: number | null;

  manager_name_en: string | null;

  manager_name_cn: string | null;

  employment_type:
    | EmploymentType
    | null;

  employment_status:
    | EmployeeStatus
    | "Terminated"
    | null;

  join_date: string | null;

  work_location: string | null;

  team_name: string | null;

  include_in_schedule?: boolean | number | string | null;

  include_in_attendance?: boolean | number | string | null;

  show_in_org_chart?: boolean | number | string | null;

  show_in_directory?: boolean | number | string | null;
};

type FormState = {
  userId: string;

  employeeId: string;

  name: string;

  nameCn: string;

  department: string;

  positionId: string;

  managerId: string;

  location: string;

  employmentType: EmploymentType;

  joinDate: string;

  status: EmployeeStatus;

  includeInSchedule: boolean;

  includeInAttendance: boolean;

  showInOrgChart: boolean;

  showInDirectory: boolean;
};

type ApiListResponse = {
  data: ApiEmployee[];

  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type ApiPositionResponse = {
  data: Position[];
};

/* =========================================================
   TEXT
========================================================= */

const ORGANIZATION_TEXT = {
  management: [
    "Organization Management",
    "组织管理",
  ],

  title: [
    "Employee / Member Management",
    "员工 / 成员管理",
  ],

  description: [
    "Manage employee information, organization assignments, and employment status.",
    "管理员工信息、组织分配及员工状态。",
  ],

  totalEmployees: [
    "Total Employees",
    "员工总数",
  ],

  activeEmployees: [
    "Active Employees",
    "在职员工",
  ],

  onLeave: [
    "On Leave",
    "休假员工",
  ],

  departments: [
    "Divisions",
    "部门",
  ],

  newThisMonth: [
    "New This Month",
    "本月新员工",
  ],

  employeeDirectory: [
    "Employee Directory",
    "员工目录",
  ],

  employeeDirectoryDescription: [
    "View and manage all organization members.",
    "查看和管理员工组织成员。",
  ],

  search: [
    "Search employee...",
    "搜索员工...",
  ],

  allDepartments: [
    "All Divisions",
    "全部部门",
  ],

  allStatuses: [
    "All Status",
    "所有状态",
  ],

  allEmploymentTypes: [
    "All Employment Types",
    "所有雇佣类型",
  ],

  addEmployee: [
    "Add Employee",
    "添加员工",
  ],

  employeeId: [
    "Employee ID",
    "员工编号",
  ],

  employee: [
    "Employee",
    "员工",
  ],

  department: [
    "Division",
    "部门",
  ],

  position: [
    "Position",
    "职位",
  ],

  manager: [
    "Reports To",
    "汇报对象",
  ],

  employmentType: [
    "Employment Type",
    "雇佣类型",
  ],

  status: [
    "Status",
    "状态",
  ],

  action: [
    "Action",
    "操作",
  ],

  view: [
    "View",
    "查看",
  ],

  edit: [
    "Edit",
    "编辑",
  ],

  deleteEmployee: [
    "Delete",
    "删除",
  ],

  noData: [
    "No employees found.",
    "未找到员工。",
  ],

  loading: [
    "Loading employees...",
    "正在加载员工...",
  ],

  loadingPositions: [
    "Loading positions...",
    "正在加载职位...",
  ],

  employees: [
    "employees",
    "员工",
  ],

  profile: [
    "Employee Profile",
    "员工资料",
  ],

  personalInformation: [
    "Personal Information",
    "个人信息",
  ],

  organizationInformation: [
    "Organization Information",
    "组织信息",
  ],

  employmentInformation: [
    "Employment Information",
    "雇佣信息",
  ],

  fullName: [
    "Full Name",
    "姓名",
  ],

  chineseName: [
    "Chinese Name",
    "中文姓名",
  ],

  location: [
    "Work Location",
    "工作地点",
  ],

  joinDate: [
    "Join Date",
    "入职日期",
  ],

  close: [
    "Close",
    "关闭",
  ],

  saveEmployee: [
    "Save Employee",
    "保存员工",
  ],

  cancel: [
    "Cancel",
    "取消",
  ],

  newEmployee: [
    "Assign Employee",
    "分配员工",
  ],

  selectEmployee: [
    "Select Employee",
    "选择员工",
  ],

  selectEmployeePlaceholder: [
    "Select an employee...",
    "选择员工...",
  ],

  selectPosition: [
    "Select position...",
    "选择职位...",
  ],

  selectManager: [
    "Select reports to...",
    "请选择汇报对象...",
  ],

  noPosition: [
    "No Position",
    "未设置职位",
  ],

  noManager: [
    "No Reports To",
    "无汇报对象",
  ],

  required: [
    "Required fields are missing.",
    "必填字段不能为空。",
  ],

  loadingError: [
    "Failed to load employee data.",
    "员工数据加载失败。",
  ],

  saveError: [
    "Failed to save employee.",
    "员工保存失败。",
  ],

  deactivateError: [
    "Failed to deactivate employee.",
    "员工停用失败。",
  ],

  confirmDeactivate: [
    "Are you sure you want to deactivate this employee?",
    "确定要停用该员工吗？",
  ],

  database: [
    "Database",
    "数据库",
  ],
} as const;

/* =========================================================
   TEXT HELPER
========================================================= */

function organizationText(
  key: keyof typeof ORGANIZATION_TEXT,
  language: OrganizationLanguage,
): string {
  return ORGANIZATION_TEXT[key][
    language === "cn" ? 1 : 0
  ];
}

/* =========================================================
   FORM
========================================================= */

const EMPTY_FORM: FormState = {
  userId: "",

  employeeId: "",

  name: "",

  nameCn: "",

  department: "",

  positionId: "",

  managerId: "",

  location: "",

  employmentType: "Permanent",

  joinDate: "",

  status: "Active",

  includeInSchedule: true,

  includeInAttendance: true,

  showInOrgChart: true,

  showInDirectory: true,
};

/* =========================================================
   HELPERS
========================================================= */

function toFlag(
  value: boolean | number | string | null | undefined,
  fallback = true,
): boolean {
  if (value === undefined || value === null) return fallback;
  return value === true || value === 1 || value === "1";
}

function mapEmployee(
  item: ApiEmployee,
): Employee {
  return {
    id: item.id,

    employeeId:
      item.employee_no,

    name:
      item.name_en ||
      item.name_cn ||
      item.employee_no,

    nameCn:
      item.name_cn || "",

    department:
      item.division_name_en ||
      "—",

    departmentCn:
      item.division_name_cn ||
      item.division_name_en ||
      "—",

    position:
      item.position_name_en ||
      "—",

    positionCn:
      item.position_name_cn ||
      item.position_name_en ||
      "—",

    positionId:
      item.position_id,

    manager:
      item.manager_name_en ||
      "—",

    managerCn:
      item.manager_name_cn ||
      item.manager_name_en ||
      "—",

    managerId:
      item.manager_id,

    location:
      item.work_location ||
      "—",

    employmentType:
      item.employment_type ||
      "Permanent",

    joinDate:
      item.join_date || "",

    status:
      item.employment_status ===
        "Terminated"
        ? "Inactive"
        : item.employment_status ||
          "Active",

    includeInSchedule: toFlag(item.include_in_schedule, true),

    includeInAttendance: toFlag(item.include_in_attendance, true),

    showInOrgChart: toFlag(item.show_in_org_chart, true),

    showInDirectory: toFlag(item.show_in_directory, true),

    hasOrganization: item.employment_status != null,
  };
}

function positionMatchesDivision(position: Position, department: string): boolean {
  const target = department.trim().toLowerCase();
  if (!target || target === "—") return position.division_id == null;
  const divisionName = position.division_name_en?.trim().toLowerCase() ?? "";
  if (divisionName === target) return true;
  const positionName = position.name_en.trim().toLowerCase();
  return positionName === target || positionName.startsWith(`${target} `);
}

function isSupervisorPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "supervisor";
}

function isGeneralManagerPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase() === "general manager";
}

function isStaffPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase().endsWith("staff") ?? false;
}

function isTechnicianPositionName(name: string | null | undefined): boolean {
  return name?.trim().toLowerCase().endsWith("technician") ?? false;
}

function findGeneralManagerId(
  employees: Employee[],
  excludeUserId?: string,
): string {
  const gm = employees.find(
    (employee) =>
      String(employee.id) !== excludeUserId &&
      employee.status === "Active" &&
      isGeneralManagerPositionName(employee.position),
  );
  return gm ? String(gm.id) : "";
}

function sameDepartmentName(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = left?.trim().toLowerCase() ?? "";
  const b = right?.trim().toLowerCase() ?? "";
  if (!a || !b || a === "—" || b === "—") return false;
  return a === b;
}

/** UI label for employees/positions with no bound division (`division_id` null). */
function managementDivisionLabel(language: OrganizationLanguage): string {
  return language === "cn" ? "管理层" : "Management";
}

function isUnsetDivisionName(value: string | null | undefined): boolean {
  const normalized = value?.trim() ?? "";
  return (
    !normalized ||
    normalized === "—" ||
    normalized.toLowerCase() === "management" ||
    normalized === "管理层"
  );
}

function displayDivisionName(
  value: string | null | undefined,
  language: OrganizationLanguage,
): string {
  return isUnsetDivisionName(value)
    ? managementDivisionLabel(language)
    : value!.trim();
}

/** Reports To choices depend on the employee's selected position. */
function isEligibleSupervisorCandidate(
  candidate: Employee,
  selectedPositionName: string | null | undefined,
  employeeDepartment: string,
): boolean {
  if (isSupervisorPositionName(selectedPositionName)) {
    return isGeneralManagerPositionName(candidate.position);
  }
  if (isTechnicianPositionName(selectedPositionName)) {
    return (
      isStaffPositionName(candidate.position) &&
      sameDepartmentName(candidate.department, employeeDepartment)
    );
  }
  if (isStaffPositionName(selectedPositionName)) {
    return isSupervisorPositionName(candidate.position);
  }
  return true;
}

/* =========================================================
   PAGE
========================================================= */

export function EmployeesManager() {
  const { t } = useLang();
  const guardWrite = useGuestWriteGuard();

  const organizationLanguage: OrganizationLanguage =
    t.safety.management ===
    "安全管理"
      ? "cn"
      : "en";

  /* =======================================================
     STATE
  ======================================================= */

  const [employees, setEmployees] =
    useState<Employee[]>([]);

  const [positions, setPositions] =
    useState<Position[]>([]);

  const [
    loadingEmployees,
    setLoadingEmployees,
  ] = useState(true);

  const [
    loadingPositions,
    setLoadingPositions,
  ] = useState(true);

  const [
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained so a failed position load still updates state
    positionsError,
    setPositionsError,
  ] = useState<string | null>(null);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    departmentFilter,
    setDepartmentFilter,
  ] = useState("all");

  const [
    statusFilter,
    setStatusFilter,
  ] = useState("Active");

  const [
    employmentTypeFilter,
    setEmploymentTypeFilter,
  ] = useState("all");

  const [
    selectedEmployee,
    setSelectedEmployee,
  ] = useState<Employee | null>(
    null,
  );

  const [openActionEmployeeId, setOpenActionEmployeeId] =
    useState<number | null>(null);

  const [
    showForm,
    setShowForm,
  ] = useState(false);

  const [
    editingEmployee,
    setEditingEmployee,
  ] = useState<Employee | null>(
    null,
  );

  const [
    form,
    setForm,
  ] = useState<FormState>(
    EMPTY_FORM,
  );

  const [
    confirmDialog,
    setConfirmDialog,
  ] = useState<{
    action: "delete";
    employee: Employee;
  } | null>(null);

  const [
    noticeDialog,
    setNoticeDialog,
  ] = useState<{
    title: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (openActionEmployeeId === null) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target;

      if (target instanceof Element && target.closest("[data-employee-actions]")) {
        return;
      }

      setOpenActionEmployeeId(null);
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [openActionEmployeeId]);

  /* =======================================================
     LOAD EMPLOYEES
  ======================================================= */

  const loadEmployees =
    useCallback(
      async () => {
        setLoadingEmployees(true);

        try {
          const response =
            await fetch(
              "/api/organization/employees?limit=100",
              {
                method: "GET",
                cache: "no-store",
              },
            );

          const payload =
            (await response.json()) as
              | ApiListResponse
              | {
                  error?: string;
                };

          if (!response.ok) {
            throw new Error(
              "error" in payload
                ? payload.error ||
                    organizationText(
                      "loadingError",
                      organizationLanguage,
                    )
                : organizationText(
                    "loadingError",
                    organizationLanguage,
                  ),
            );
          }

          const rows =
            "data" in payload
              ? payload.data
              : [];

          setEmployees(
            rows
              .filter(
                (item) =>
                  item.employee_no !==
                  "SUPERADMIN",
              )
              .map(mapEmployee),
          );
        } catch (error) {
          console.error(
            "loadEmployees failed",
            error,
          );

          setNoticeDialog({
            title:
              organizationLanguage === "cn"
                ? "加载失败"
                : "Loading failed",
            message: organizationText(
              "loadingError",
              organizationLanguage,
            ),
          });
        } finally {
          setLoadingEmployees(false);
        }
      },
      [organizationLanguage],
    );

  /* =======================================================
     LOAD POSITIONS
  ======================================================= */

  const loadPositions =
    useCallback(
      async () => {
        setLoadingPositions(true);
        setPositionsError(null);

        try {
          const response =
            await fetch(
              "/api/organization/positions",
              {
                method: "GET",
                cache: "no-store",
              },
            );

          const payload =
            (await response.json()) as
              | ApiPositionResponse
              | {
                  error?: string;
                };

          if (!response.ok) {
            throw new Error(
              "error" in payload
                ? payload.error
                : organizationText(
                    "loadingPositions",
                    organizationLanguage,
                  ),
            );
          }

          setPositions(
            "data" in payload
              ? payload.data
              : [],
          );
        } catch (error) {
          setPositions([]);
          setPositionsError(
            error instanceof Error
              ? error.message
              : organizationText(
                  "loadingPositions",
                  organizationLanguage,
                ),
          );
        } finally {
          setLoadingPositions(false);
        }
      },
      [organizationLanguage],
    );

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load employees and positions on mount
    void loadEmployees();

    void loadPositions();
  }, [
    loadEmployees,
    loadPositions,
  ]);

  /* =======================================================
     DEPARTMENTS
  ======================================================= */

  const departments =
    useMemo(() => {
      const labels = new Set(
        employees.map((employee) =>
          displayDivisionName(employee.department, organizationLanguage),
        ),
      );
      return Array.from(labels).sort((left, right) => left.localeCompare(right));
    }, [employees, organizationLanguage]);

  /* =======================================================
     DIRECTORY VISIBILITY
  ======================================================= */

  /*
   * Directory visibility comes from show_in_directory.
   * People with the flag off stay in `employees` so they can still
   * be selected as a Supervisor.
   */
  const isDirectoryEmployee = useCallback(
    (employee: Employee) =>
      Boolean(employee.positionId) && employee.showInDirectory,
    [],
  );

  const directoryEmployees =  
    useMemo(
      () =>
        employees.filter(
          isDirectoryEmployee,
        ),
      [
        employees,
        isDirectoryEmployee,
      ],
    );

  /* =======================================================
     FILTER
  ======================================================= */

  const filteredEmployees =
    useMemo(() => {
      const keyword =
        search
          .trim()
          .toLowerCase();

      return directoryEmployees.filter(
        (employee) => {
          const matchesSearch =
            !keyword ||
            employee.employeeId
              .toLowerCase()
              .includes(keyword) ||
            employee.name
              .toLowerCase()
              .includes(keyword) ||
            employee.nameCn
              .toLowerCase()
              .includes(keyword) ||
            displayDivisionName(employee.department, organizationLanguage)
              .toLowerCase()
              .includes(keyword) ||
            employee.position
              .toLowerCase()
              .includes(keyword) ||
            employee.manager
              .toLowerCase()
              .includes(keyword);

          const matchesDepartment =
            departmentFilter === "all" ||
            displayDivisionName(employee.department, organizationLanguage) ===
              departmentFilter;

          const matchesStatus =
            statusFilter === "all" ||
            employee.status ===
              statusFilter;

          const matchesEmploymentType =
            employmentTypeFilter ===
              "all" ||
            employee.employmentType ===
              employmentTypeFilter;

          return (
            matchesSearch &&
            matchesDepartment &&
            matchesStatus &&
            matchesEmploymentType
          );
        },
      );
    }, [
      directoryEmployees,
      search,
      departmentFilter,
      statusFilter,
      employmentTypeFilter,
      organizationLanguage,
    ]);

  /* =======================================================
     KPI
  ======================================================= */

  const activeCount =
    directoryEmployees.filter(
      (employee) =>
        employee.status ===
        "Active",
    ).length;

  const leaveCount =
    directoryEmployees.filter(
      (employee) =>
        employee.status ===
        "On Leave",
    ).length;

  const newEmployeeCount =
    directoryEmployees.filter(
      (employee) => {
        if (!employee.joinDate) {
          return false;
        }

        const joinDate =
          new Date(
            employee.joinDate,
          );

        const now =
          new Date();

        return (
          joinDate.getMonth() ===
            now.getMonth() &&
          joinDate.getFullYear() ===
            now.getFullYear()
        );
      },
    ).length;

  /* =======================================================
     EMPLOYEES WITHOUT ORGANIZATION DATA
  ======================================================= */

  const availableEmployees =
    useMemo(() => {
      /*
       * API GET mengembalikan semua users
       * kecuali SUPERADMIN.
       *
       * Employee yang belum punya
       * position / organization record
       * dianggap available untuk assignment.
       */

      return employees.filter((employee) => !employee.hasOrganization);
    }, [employees]);

  /* =======================================================
     ADD
  ======================================================= */

  function openAddForm() {
    setEditingEmployee(null);

    setForm(
      EMPTY_FORM,
    );

    setShowForm(true);
  }

  /* =======================================================
     EDIT
  ======================================================= */

  function openEditForm(
    employee: Employee,
  ) {
    setEditingEmployee(
      employee,
    );

    setForm({
      userId: String(
        employee.id,
      ),

      employeeId:
        employee.employeeId,

      name: employee.name,

      nameCn:
        employee.nameCn,

      department:
        employee.department,

      positionId:
        employee.positionId
          ? String(
              employee.positionId,
            )
          : "",

      managerId: employee.managerId
        ? String(employee.managerId)
        : "",

      location:
        employee.location ===
        "—"
          ? ""
          : employee.location,

      employmentType:
        employee.employmentType,

      joinDate:
        employee.joinDate,

      status:
        employee.status,

      includeInSchedule: employee.includeInSchedule,

      includeInAttendance: employee.includeInAttendance,

      showInOrgChart: employee.showInOrgChart,

      showInDirectory: employee.showInDirectory,
    });

    setShowForm(true);
  }

  /* =======================================================
     SELECT EXISTING EMPLOYEE
  ======================================================= */

  function handleUserSelect(
    userId: string,
  ) {
    const employee =
      employees.find(
        (item) =>
          String(item.id) ===
          userId,
      );

    if (!employee) {
      setForm((current) => ({
        ...current,

        userId,

        employeeId: "",

        name: "",

        nameCn: "",

        managerId: "",
      }));

      return;
    }

    setForm((current) => {
      return {
        ...current,

        userId,

        employeeId:
          employee.employeeId,

        name: employee.name,

        nameCn:
          employee.nameCn,

        department:
          employee.department,

        positionId: "",

        managerId: employee.managerId
          ? String(employee.managerId)
          : current.managerId,

        // Inactive employees are shown again in Assign Employee.
        // Selecting them means re-activate the existing organization record.
        status:
          employee.status === "Inactive"
            ? "Active"
            : employee.status,

        includeInSchedule: employee.includeInSchedule,
        includeInAttendance: employee.includeInAttendance,
        showInOrgChart: employee.showInOrgChart,
        showInDirectory: employee.showInDirectory,
      };
    });
  }

  function applyPositionHierarchy(
    positionId: string,
  ) {
    const position = positions.find((item) => String(item.id) === positionId);
    const gmPosition = isGeneralManagerPositionName(position?.name_en);

    setForm((current) => {
      // GM has no Reports To.
      if (gmPosition) {
        return {
          ...current,
          positionId,
          managerId: "",
        };
      }

      const stillValid = employees.some(
        (employee) =>
          employee.id !== Number(current.userId) &&
          String(employee.id) === current.managerId &&
          isEligibleSupervisorCandidate(employee, position?.name_en, current.department),
      );

      let managerId = stillValid ? current.managerId : "";
      // Prefill Supervisor → GM when the field is empty / invalid.
      if (!managerId && isSupervisorPositionName(position?.name_en)) {
        managerId = findGeneralManagerId(employees, current.userId);
      }

      return {
        ...current,
        positionId,
        managerId,
      };
    });
  }

  /* =======================================================
     SAVE
  ======================================================= */

  async function saveEmployee() {
    if (!guardWrite()) {
      return;
    }

    const department =
      form.department.trim() && form.department.trim() !== "—"
        ? form.department.trim()
        : null;

    if (
      !form.userId ||
      !form.employeeId.trim() ||
      !form.name.trim() ||
      !form.positionId
    ) {
      window.alert(
        organizationText(
          "required",
          organizationLanguage,
        ),
      );

      return;
    }

    setSaving(true);

    try {
      const payloadBody = {
        employee_id: form.employeeId.trim(),
        user_id: Number(form.userId),
        name: form.name.trim(),
        name_cn: form.nameCn.trim() || null,
        department,
        position_id: form.positionId
          ? Number(form.positionId)
          : null,
        manager_id: form.managerId
          ? Number(form.managerId)
          : null,
        employment_type: form.employmentType,
        employment_status: form.status,
        join_date: form.joinDate || null,
        work_location: form.location.trim() || null,
        include_in_schedule: form.includeInSchedule,
        include_in_attendance: form.includeInAttendance,
        show_in_org_chart: form.showInOrgChart,
        show_in_directory: form.showInDirectory,
      };

      const isEditing = Boolean(editingEmployee);

      let response = await fetch(
        isEditing
          ? `/api/organization/employees/${form.userId}`
          : "/api/organization/employees",
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payloadBody),
        },
      );

      let payload = await response.json();

      // Some existing organization records can have no position_id yet,
      // so the GET data looks unassigned even though the database record exists.
      // If POST reports a duplicate, update that existing organization record.
      const duplicateExists =
        !isEditing &&
        !response.ok &&
        typeof payload?.error === "string" &&
        payload.error
          .toLowerCase()
          .includes("organization data already exists");

      if (duplicateExists) {
        response = await fetch(
          `/api/organization/employees/${form.userId}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payloadBody),
          },
        );

        payload = await response.json();
      }

      if (!response.ok) {
        if (handleGuestForbiddenResponse(response.status, payload, isEditing ? "PUT" : "POST")) {
          return;
        }
        throw new Error(
          payload?.error ||
            organizationText(
              "saveError",
              organizationLanguage,
            ),
        );
      }

      setShowForm(false);

      setEditingEmployee(
        null,
      );

      setForm(
        EMPTY_FORM,
      );

      await loadEmployees();
    } catch (error) {
      console.error(
        "saveEmployee failed",
        error,
      );

      setNoticeDialog({
        title:
          organizationLanguage === "cn"
            ? "保存失败"
            : "Save failed",
        message:
          error instanceof Error
            ? error.message
            : organizationText(
                "saveError",
                organizationLanguage,
              ),
      });
    } finally {
      setSaving(false);
    }
  }

  /* =======================================================
     DEACTIVATE / REACTIVATE CONFIRMATION
  ======================================================= */

  function requestDeleteEmployee(employee: Employee) {
    if (!guardWrite()) {
      return;
    }

    if (employee.status === "Active") {
      setNoticeDialog({
        title: organizationLanguage === "cn" ? "无法删除" : "Cannot delete",
        message:
          organizationLanguage === "cn"
            ? `${employee.name} 仍为在职状态。请先在编辑表单中将状态改为停用。`
            : `${employee.name} is still Active. Change the status to Inactive in the form before deleting.`,
      });
      return;
    }

    setConfirmDialog({
      action: "delete",
      employee,
    });
  }

  async function performDelete(employee: Employee) {
    try {
      const response = await fetch(
        `/api/organization/employees/${employee.id}`,
        { method: "DELETE" },
      );
      const payload = await response.json();

      if (!response.ok) {
        if (handleGuestForbiddenResponse(response.status, payload, "DELETE")) {
          return;
        }
        throw new Error(
          payload?.error ||
            (organizationLanguage === "cn"
              ? "删除员工失败。"
              : "Failed to delete employee."),
        );
      }

      setSelectedEmployee((current) =>
        current?.id === employee.id ? null : current,
      );
      await loadEmployees();
    } catch (error) {
      console.error("deleteEmployee failed", error);
      setNoticeDialog({
        title: organizationLanguage === "cn" ? "操作失败" : "Action failed",
        message:
          error instanceof Error
            ? error.message
            : organizationLanguage === "cn"
              ? "删除员工失败。"
              : "Failed to delete employee.",
      });
    }
  }

  async function confirmEmployeeAction() {
    if (!confirmDialog) {
      return;
    }

    const { action, employee } = confirmDialog;
    setConfirmDialog(null);

    if (action === "delete") {
      await performDelete(employee);
    }
  }

  /* =======================================================
     POSITION DISPLAY
  ======================================================= */

  function positionName(
    position: Position,
  ) {
    return organizationLanguage ===
      "cn"
      ? position.name_cn ||
          position.name_en
      : position.name_en;
  }

  /* =======================================================
     MANAGER DISPLAY
  ======================================================= */

  function managerName(
    employee: Employee,
  ) {
    if (!employee.managerId) {
      return organizationText(
        "noManager",
        organizationLanguage,
      );
    }

    const manager =
      employees.find(
        (item) =>
          item.id ===
          employee.managerId,
      );

    if (!manager) {
      return employee.manager;
    }

    return organizationLanguage ===
      "cn"
      ? manager.nameCn ||
          manager.name
      : manager.name;
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <OrganizationGate allow={(access) => access.canViewOrganizationEmployees}>
    <div className="organization-page min-h-full space-y-5 p-5 md:p-6 xl:p-8">
        <style>{`
          .organization-page {
            --org-cyan: 34 211 238;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            text-rendering: optimizeLegibility;
            color: rgb(var(--text));
          }

          .organization-page *,
          .organization-page button,
          .organization-page input,
          .organization-page select,
          .organization-page textarea {
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            text-rendering: optimizeLegibility;
          }

          [data-theme="light"] .organization-page .employee-card {
            background: #ffffff;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 18px rgba(15, 23, 42, 0.05);
          }

          [data-theme="dark"] .organization-page .employee-card {
            background: #1e2c46;
            box-shadow: none;
          }

          .organization-card {
            border: 1px solid var(--border);
            background: var(--surface);
            transition:
              border-color .25s ease,
              box-shadow .25s ease,
              background-color .25s ease;
          }

          .organization-card:hover {
            border-color:
              rgb(var(--org-cyan) / .20);

            box-shadow:
              0 12px 32px
              rgb(8 47 73 / .10);
          }

          .organization-row {
            transition:
              background-color .2s ease,
              border-color .2s ease;
          }

          .organization-row:hover {
            background:
              rgb(var(--org-cyan) / .035);
          }

          .organization-input {
            width: 100%;
            min-height: 40px;
            border: 1px solid rgb(var(--border));
            background: rgb(var(--surface));
            color: rgb(var(--text));
            border-radius: 10px;
            padding: 10px 12px;
            font-size: 11px;
            font-weight: 600;
            line-height: 1.25;
            outline: none;
            transition:
              border-color .2s ease,
              background-color .2s ease,
              box-shadow .2s ease;
          }

          .organization-input:focus {
            border-color:
              rgb(var(--org-cyan) / .55);
            box-shadow:
              0 0 0 3px
              rgb(var(--org-cyan) / .08);
          }

          .organization-page .directory-control {
            cursor: pointer;
          }

          .organization-page select.directory-control {
            appearance: none;
            padding-right: 34px;
            background-repeat: no-repeat;
            background-position: right 12px center;
          }

          [data-theme="light"] .organization-page .dept-it {
            border-color: #67e8f9;
            background: #cffafe;
            color: #0e7490;
          }

          [data-theme="light"] .organization-page .dept-mes {
            border-color: #c4b5fd;
            background: #ede9fe;
            color: #6d28d9;
          }

          [data-theme="light"] .organization-page .dept-logistics {
            border-color: #fdba74;
            background: #ffedd5;
            color: #c2410c;
          }

          [data-theme="light"] .organization-page .directory-control {
            background-color: #ffffff;
            border: 1px solid #c5d0de;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
          }

          [data-theme="light"] .organization-page .directory-control:hover {
            border-color: rgb(var(--org-cyan) / .65);
            background-color: #f8fbff;
          }

          [data-theme="light"] .organization-page select.directory-control {
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5' stroke='%2364748b' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
          }

          [data-theme="dark"] .organization-page .directory-control {
            background-color: #1a2740;
            border: 1px solid #314560;
            color: #d5deea;
            box-shadow: none;
          }

          [data-theme="dark"] .organization-page .directory-control:hover {
            border-color: #45607f;
            background-color: #21304c;
          }

          [data-theme="dark"] .organization-page select.directory-control {
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5' stroke='%239fb0cc' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
          }

          .organization-input::placeholder {
            color:
              rgb(var(--text-muted));
            opacity: 1;
            font-weight: 500;
          }

          .organization-input:disabled {
            opacity: .65;
            cursor: not-allowed;
          }

          .organization-page .compact-form-control {
            min-height: 36px;
            padding: 8px 10px;
            font-size: 11px;
            font-weight: 600;
            border-radius: 9px;
          }

          .dark .organization-page .compact-form-control {
            background: #111c31 !important;
            color: #f8fafc !important;
            border-color: #334155 !important;
            color-scheme: dark;
          }

          .dark .organization-page .compact-form-control option {
            background: #111c31 !important;
            color: #f8fafc !important;
          }

          .organization-page input[type="date"]::-webkit-calendar-picker-indicator {
            opacity: .7;
          }

          .organization-page .text-text {
            color: rgb(var(--text)) !important;
          }

          .organization-page .text-text-muted {
            color: rgb(var(--text-muted)) !important;
          }

          .organization-page .text-text-dim {
            color: rgb(var(--text-dim)) !important;
          }

          .organization-page h1,
          .organization-page h2,
          .organization-page h3,
          .organization-page p,
          .organization-page span,
          .organization-page label,
          .organization-page th,
          .organization-page td,
          .organization-page button {
            text-shadow: none;
          }

          .organization-page .organization-strong-text {
            color: rgb(var(--text)) !important;
            font-weight: 700 !important;
          }

          .organization-page .organization-muted-text {
            color: rgb(var(--text-muted)) !important;
            font-weight: 500 !important;
          }

          .organization-page .organization-dim-text {
            color: rgb(var(--text-dim)) !important;
            font-weight: 500 !important;
          }

          /* Solid status pills, matching the Attendance style */
          .organization-page .status-active {
            border-color: rgb(16 185 129 / .25) !important;
            background: rgb(16 185 129) !important;
            color: #ffffff !important;
          }

          .organization-page .status-on-leave {
            border-color: rgb(245 158 11 / .25) !important;
            background: rgb(245 158 11) !important;
            color: #ffffff !important;
          }

          .organization-page .status-inactive {
            border-color: rgb(100 116 139 / .25) !important;
            background: rgb(100 116 139) !important;
            color: #ffffff !important;
          }

          .organization-page .status-resigned {
            border-color: rgb(244 63 94 / .25) !important;
            background: rgb(244 63 94) !important;
            color: #ffffff !important;
          }

          /* Strong light/dark contrast */
          .dark .organization-page {
            color: #f8fafc;
          }

          .dark .organization-page .text-text {
            color: #f8fafc !important;
          }

          .dark .organization-page .text-text-muted {
            color: #cbd5e1 !important;
          }

          .dark .organization-page .text-text-dim {
            color: #94a3b8 !important;
          }

          .dark .organization-page th {
            color: #cbd5e1 !important;
          }

          .dark .organization-page td {
            color: #f8fafc;
          }

          .dark .organization-page .organization-input {
            color: #f8fafc !important;
            background: #111c31 !important;
            border-color: #334155 !important;
          }

          [data-theme="dark"] .organization-page input.directory-control,
          [data-theme="dark"] .organization-page select.directory-control {
            background-color: #1a2740 !important;
            border-color: #314560 !important;
            color: #d5deea !important;
          }

          [data-theme="dark"] .organization-page select.directory-control {
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5' stroke='%239fb0cc' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") !important;
            background-repeat: no-repeat !important;
            background-position: right 12px center !important;
          }

          [data-theme="dark"] .organization-page .directory-control::placeholder {
            color: #8b9bb8 !important;
          }

          .dark .organization-page .organization-input::placeholder {
            color: #94a3b8 !important;
          }

          .dark .organization-page select option {
            color: #f8fafc;
            background: #111c31;
          }

          .dark .organization-page .bg-bg,
          .dark .organization-page .bg-bg\/20,
          .dark .organization-page .bg-bg\/30 {
            color: #f8fafc;
          }

          .organization-page .icon-accent {
            color: #22d3ee !important;
            background: rgb(34 211 238 / .10) !important;
          }

          .organization-page .compact-form-control {
            min-height: 36px;
            padding-top: 8px;
            padding-bottom: 8px;
            font-size: 11px;
            font-weight: 600;
          }

          .organization-page .compact-readonly-control {
            min-height: 40px;
            display: flex;
            align-items: center;
            padding: 0 12px;
            border: 1px solid #fbfbfd;
            border-radius: 10px;
            background: #f4f7fb;
            color: #64748b;
            font-size: 11px;
            font-weight: 600;
          }

          [data-theme="dark"] .organization-page .compact-readonly-control {
            background: #1c2942;
            border-color: #151f32;
            color: #8b9bb8;
          }

          [data-theme="light"] .organization-page .assign-field {
            background: #f1f5f9;
            border: 1px solid #e2e8f0;
          }

          [data-theme="light"] .organization-page .assign-field:focus,
          [data-theme="light"] .organization-page .assign-field:focus-visible {
            border-color: rgb(var(--org-cyan) / .7);
            box-shadow: 0 0 0 3px rgb(var(--org-cyan) / .12);
          }

          [data-theme="light"] .organization-page .assign-field::placeholder {
            color: #0f172a;
            opacity: 0.5;
            font-weight: 400;
          }

          [data-theme="dark"] .organization-page .assign-field::placeholder {
            color: #e8eef8 !important;
            opacity: 0.5;
            font-weight: 400;
          }

          [data-theme="dark"] .organization-page .assign-field {
            background: #121c2e !important;
            border: 1px solid #2a3b55 !important;
            color: #e8eef8 !important;
          }

          [data-theme="dark"] .organization-page .assign-field:focus,
          [data-theme="dark"] .organization-page .assign-field:focus-visible {
            border-color: rgb(34 211 238 / .75) !important;
            box-shadow: 0 0 0 3px rgb(34 211 238 / .16) !important;
          }

          .dark .organization-page select {
            color-scheme: dark;
          }

          .organization-page select {
            color-scheme: light;
          }

          @media (prefers-reduced-motion: reduce) {
            .organization-card,
            .organization-row,
            .organization-input {
              transition: none !important;
            }
          }
        `}</style>

        {/* =================================================
            HEADER
        ================================================= */}

        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-50/80 text-cyan-500 shadow-sm dark:border-cyan-400/25 dark:bg-cyan-500/10 dark:text-cyan-300">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M16 21V19C16 17.8954 15.1046 17 14 17H6C4.89543 17 4 17.8954 4 19V21"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="10"
                  cy="7"
                  r="3"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M20 21V19C20 17.3431 18.6569 16 17 16.35M16 4.13C16.8626 4.35118 17.5 5.13382 17.5 6.05C17.5 6.96618 16.8626 7.74882 16 7.97"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-text-dim">
                  {organizationText(
                    "management",
                    organizationLanguage,
                  )}
                </span>
              </div>

              <h1 className="mt-0.5 truncate text-[18px] font-bold leading-tight tracking-[-0.02em] text-text">
                {organizationText(
                  "title",
                  organizationLanguage,
                )}
              </h1>

              <p className="mt-1 max-w-3xl text-[10px] leading-relaxed text-text-muted">
                {organizationText(
                  "description",
                  organizationLanguage,
                )}
              </p>
            </div>
          </div>

          {/* GLOBAL LANGUAGE SWITCH IS IN APPSHELL */}

          <button
            type="button"
            onClick={openAddForm}
            disabled={
              availableEmployees.length ===
              0
            }
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500 px-3.5 py-2 text-[10px] font-extrabold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-cyan-400 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-cyan-400/40 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="text-base leading-none">
              +
            </span>

            {organizationText(
              "addEmployee",
              organizationLanguage,
            )}
          </button>
        </div>

        {/* =================================================
            KPI
        ================================================= */}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            title={organizationText(
              "totalEmployees",
              organizationLanguage,
            )}
            value={
              directoryEmployees.length
            }
            icon="people"
            tone="cyan"
          />

          <KpiCard
            title={organizationText(
              "activeEmployees",
              organizationLanguage,
            )}
            value={activeCount}
            icon="check"
            tone="green"
          />

          <KpiCard
            title={organizationText(
              "onLeave",
              organizationLanguage,
            )}
            value={leaveCount}
            icon="clock"
            tone="amber"
          />

          <KpiCard
            title={organizationText(
              "departments",
              organizationLanguage,
            )}
            value={
              departments.length
            }
            icon="grid"
            tone="purple"
          />

          <KpiCard
            title={organizationText(
              "newThisMonth",
              organizationLanguage,
            )}
            value={
              newEmployeeCount
            }
            icon="plus"
            tone="cyan"
          />
        </div>

        {/* =================================================
            DIRECTORY
        ================================================= */}

        <section className="organization-card overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
          <div className="border-b border-border-subtle bg-surface p-4 md:p-5">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-500/5 text-[12px] text-cyan-500 dark:text-cyan-300">
                      👥
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-[12px] font-bold text-text">
                        {organizationText(
                          "employeeDirectory",
                          organizationLanguage,
                        )}
                      </h2>
                      <p className="mt-0.5 text-[9px] text-text-muted">
                        {organizationText(
                          "employeeDirectoryDescription",
                          organizationLanguage,
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                <span className="self-start rounded-full border border-border bg-surface px-2.5 py-1 text-[9px] font-semibold text-text-muted lg:self-auto">
                  {filteredEmployees.length} / {directoryEmployees.length} {organizationText(
                    "employees",
                    organizationLanguage,
                  )}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {/* SEARCH */}
                <div className="relative w-full xl:col-span-1">
                  <span
                    className="pointer-events-none absolute left-3 top-1/2 z-20 flex -translate-y-1/2 items-center justify-center text-text-dim"
                    aria-hidden="true"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle
                        cx="11"
                        cy="11"
                        r="7"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <path
                        d="M16.5 16.5L21 21"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>

                  <input
                    type="text"
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    placeholder={organizationText(
                      "search",
                      organizationLanguage,
                    )}
                    className="organization-input directory-control rounded-xl"
                    style={{
                      paddingLeft: "40px",
                      paddingRight: "12px",
                    }}
                  />
                </div>

                {/* DEPARTMENT */}
                <select
                  value={departmentFilter}
                  onChange={(event) =>
                    setDepartmentFilter(event.target.value)
                  }
                  className="organization-input directory-control rounded-xl"
                >
                  <option value="all">
                    {organizationText(
                      "allDepartments",
                      organizationLanguage,
                    )}
                  </option>
                  {departments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>

                {/* STATUS */}
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value)
                  }
                  className="organization-input directory-control rounded-xl"
                >
                  <option value="all">
                    {organizationText(
                      "allStatuses",
                      organizationLanguage,
                    )}
                  </option>
                  <option value="Active">
                    {employmentStatusName("Active", organizationLanguage)}
                  </option>
                  <option value="Inactive">
                    {employmentStatusName("Inactive", organizationLanguage)}
                  </option>
                </select>

                {/* TYPE */}
                <select
                  value={employmentTypeFilter}
                  onChange={(event) =>
                    setEmploymentTypeFilter(event.target.value)
                  }
                  className="organization-input directory-control rounded-xl"
                >
                  <option value="all">
                    {organizationText(
                      "allEmploymentTypes",
                      organizationLanguage,
                    )}
                  </option>
                  <option value="Permanent">
                    {employmentTypeName("Permanent", organizationLanguage)}
                  </option>
                  <option value="Contract">
                    {employmentTypeName("Contract", organizationLanguage)}
                  </option>
                  <option value="Probation">
                    {employmentTypeName("Probation", organizationLanguage)}
                  </option>
                  <option value="Intern">
                    {employmentTypeName("Intern", organizationLanguage)}
                  </option>
                  <option value="Outsource">
                    {employmentTypeName("Outsource", organizationLanguage)}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div className="p-4 md:p-5">
            {loadingEmployees ? (
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-border-subtle bg-surface p-4"
                  >
                    <div className="animate-pulse">
                      <div className="flex items-center gap-3">
                        <div className="size-11 rounded-full bg-bg/60" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-32 rounded bg-bg/60" />
                          <div className="h-2.5 w-24 rounded bg-bg/50" />
                        </div>
                      </div>
                      <div className="mt-4 h-2.5 w-3/4 rounded bg-bg/50" />
                      <div className="mt-2 h-2.5 w-1/2 rounded bg-bg/50" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle px-4 py-14 text-center">
                <div className="text-xl opacity-70">👥</div>
                <p className="mt-2 text-[11px] font-medium text-text-muted">
                  {organizationText(
                    "noData",
                    organizationLanguage,
                  )}
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filteredEmployees.map((employee) => (
                  <article
                    key={employee.id}
                    className="employee-card group rounded-xl border border-border-subtle p-3.5 transition-all duration-200 hover:border-cyan-400/30"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEmployee(employee)
                        }
                        className="shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
                        aria-label={organizationText(
                          "view",
                          organizationLanguage,
                        )}
                      >
                        <Avatar
                          name={employee.name}
                          department={displayDivisionName(
                            employee.department,
                            organizationLanguage,
                          )}
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedEmployee(employee)
                            }
                            className="block min-w-0 flex-1 text-left focus:outline-none"
                          >
                            <p
                              className="truncate text-[12px] font-bold text-text"
                            >
                              {organizationLanguage === "cn"
                                ? employee.nameCn || employee.name
                                : employee.name}
                            </p>
                            {employee.nameCn &&
                              organizationLanguage !== "cn" && (
                                <p className="mt-0.5 truncate text-[9px] text-text-dim">
                                  {employee.nameCn}
                                </p>
                              )}
                          </button>

                          <div
                            className="relative shrink-0"
                            data-employee-actions
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenActionEmployeeId((current) =>
                                  current === employee.id ? null : employee.id,
                                )
                              }
                              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-text-dim transition hover:bg-surface-hover hover:text-text focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
                              aria-label="Actions"
                              aria-expanded={openActionEmployeeId === employee.id}
                              aria-haspopup="menu"
                            >
                              <span className="text-base leading-none">⋮</span>
                            </button>

                            {openActionEmployeeId === employee.id && (
                              <div
                                className="absolute right-0 top-8 z-50 w-32 overflow-hidden rounded-lg border border-border bg-surface p-1 shadow-xl"
                                role="menu"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionEmployeeId(null);
                                    setSelectedEmployee(employee);
                                  }}
                                  className="block w-full rounded-md px-2.5 py-2 text-left text-[9px] font-semibold text-text-muted transition hover:bg-surface-hover hover:text-text"
                                  role="menuitem"
                                >
                                  {organizationText("view", organizationLanguage)}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionEmployeeId(null);
                                    openEditForm(employee);
                                  }}
                                  className="block w-full rounded-md px-2.5 py-2 text-left text-[9px] font-semibold text-text-muted transition hover:bg-surface-hover hover:text-text"
                                  role="menuitem"
                                >
                                  {organizationText("edit", organizationLanguage)}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionEmployeeId(null);
                                    requestDeleteEmployee(employee);
                                  }}
                                  className="block w-full rounded-md px-2.5 py-2 text-left text-[9px] font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                                  role="menuitem"
                                >
                                  {organizationText("deleteEmployee", organizationLanguage)}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <DepartmentBadge
                            department={displayDivisionName(
                              employee.department,
                              organizationLanguage,
                            )}
                          />
                          <StatusBadge
                            status={employee.status}
                            language={organizationLanguage}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-border-subtle pt-3">
                      <div className="flex items-end justify-between gap-4">
                        <div className="min-w-0 space-y-2">
                          <div>
                            <p className="text-[8px] font-semibold uppercase tracking-wide text-text-dim">
                              {organizationText(
                                "department",
                                organizationLanguage,
                              )}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] font-semibold text-text">
                              {displayDivisionName(
                                organizationLanguage === "cn"
                                  ? employee.departmentCn
                                  : employee.department,
                                organizationLanguage,
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-[8px] font-semibold uppercase tracking-wide text-text-dim">
                              {organizationText(
                                "position",
                                organizationLanguage,
                              )}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] font-semibold text-text">
                              {organizationLanguage === "cn"
                                ? employee.positionCn
                                : employee.position}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 font-mono text-[9px] font-bold text-text-dim">
                          {employee.employeeId}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* =================================================
            CUSTOM CONFIRMATION / NOTICE DIALOG
        ================================================= */}

        {confirmDialog && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-sm rounded-2xl border border-border bg-surface shadow-[0_24px_70px_rgba(2,6,23,0.35)]"
            >
              <div className="px-5 pt-5">
                <div className="flex items-start gap-3">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 dark:text-rose-300"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 9v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      <path d="M12 17h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                      <path d="M10.3 3.7 2.9 17a2 2 0 0 0 1.75 3h14.7a2 2 0 0 0 1.75-3L13.7 3.7a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-bold text-text">
                      {organizationLanguage === "cn" ? "删除员工" : "Delete employee"}
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-muted">
                      {organizationLanguage === "cn"
                        ? `确定删除 ${confirmDialog.employee.name} 的组织分配吗？请假和排班历史会保留。`
                        : `Remove ${confirmDialog.employee.name}'s organization assignment? Leave and schedule history stay.`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="rounded-lg border border-border px-3.5 py-2 text-[11px] font-semibold text-text-muted transition hover:bg-surface-hover hover:text-text"
                >
                  {organizationText("cancel", organizationLanguage)}
                </button>
                <button
                  type="button"
                  onClick={() => void confirmEmployeeAction()}
                  className="rounded-lg bg-rose-500 px-3.5 py-2 text-[11px] font-semibold text-white transition hover:bg-rose-400"
                >
                  {organizationText("deleteEmployee", organizationLanguage)}
                </button>
              </div>
            </div>
          </div>
        )}

        {noticeDialog && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
            <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-border bg-surface shadow-[0_24px_70px_rgba(2,6,23,0.35)]">
              <div className="px-5 pt-5">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 dark:text-rose-300">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 9v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      <path d="M12 17h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                      <path d="M10.3 3.7 2.9 17a2 2 0 0 0 1.75 3h14.7a2 2 0 0 0 1.75-3L13.7 3.7a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-[13px] font-bold text-text">{noticeDialog.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-muted">{noticeDialog.message}</p>
                  </div>
                </div>
              </div>
              <div className="mt-5 flex justify-end border-t border-border-subtle px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setNoticeDialog(null)}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-[11px] font-semibold text-white transition hover:bg-cyan-400"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =================================================
            PROFILE DRAWER
        ================================================= */}

        {selectedEmployee && (
          <div className="fixed inset-0 z-50">
            <button
              type="button"
              aria-label={organizationText(
                "close",
                organizationLanguage,
              )}
              onClick={() =>
                setSelectedEmployee(
                  null,
                )
              }
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            <aside className="absolute left-1/2 top-1/2 max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-subtle bg-surface shadow-2xl">
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border-subtle bg-surface px-5 py-4">
                <h2 className="text-[12px] font-bold text-text">
                  {organizationText(
                    "profile",
                    organizationLanguage,
                  )}
                </h2>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedEmployee(
                      null,
                    )
                  }
                  className="rounded-md px-2 py-1 text-text-muted transition hover:bg-surface-hover hover:text-text"
                >
                  ✕
                </button>
              </div>

              <div className="p-5">
                <div className="rounded-xl border border-border-subtle bg-surface p-5 shadow-sm">
                  <div className="flex items-center gap-4">
                    <Avatar
                      name={
                        selectedEmployee.name
                      }
                      large
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-text">
                          {organizationLanguage ===
                          "cn"
                            ? selectedEmployee.nameCn ||
                              selectedEmployee.name
                            : selectedEmployee.name}
                        </h3>

                        <StatusBadge
                          status={
                            selectedEmployee.status
                          }
                          language={
                            organizationLanguage
                          }
                        />
                      </div>

                      <p className="mt-1 text-[11px] text-cyan-300">
                        {
                          selectedEmployee.employeeId
                        }
                      </p>

                      <p className="mt-1 text-[9px] text-text-muted">
                        {organizationLanguage ===
                        "cn"
                          ? selectedEmployee.positionCn
                          : selectedEmployee.position}{" "}
                        ·{" "}
                        {organizationLanguage ===
                        "cn"
                          ? selectedEmployee.departmentCn
                          : selectedEmployee.department}
                      </p>

                      {organizationLanguage ===
                        "en" &&
                        selectedEmployee.nameCn && (
                          <p className="mt-1 text-[9px] text-text-dim">
                            {
                              selectedEmployee.nameCn
                            }
                          </p>
                        )}
                    </div>
                  </div>
                </div>

                <ProfileSection
                  title={organizationText(
                    "personalInformation",
                    organizationLanguage,
                  )}
                  icon="👤"
                >
                  <InfoRow
                    label={organizationText(
                      "employeeId",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.employeeId
                    }
                  />

                  <InfoRow
                    label={organizationText(
                      "fullName",
                      organizationLanguage,
                    )}
                    value={
                      organizationLanguage ===
                      "cn"
                        ? selectedEmployee.nameCn ||
                          selectedEmployee.name
                        : selectedEmployee.name
                    }
                  />

                  <InfoRow
                    label={organizationText(
                      "chineseName",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.nameCn
                    }
                  />
                </ProfileSection>

                <ProfileSection
                  title={organizationText(
                    "organizationInformation",
                    organizationLanguage,
                  )}
                  icon="🏢"
                >
                  <InfoRow
                    label={organizationText(
                      "department",
                      organizationLanguage,
                    )}
                    value={
                      organizationLanguage ===
                      "cn"
                        ? selectedEmployee.departmentCn
                        : selectedEmployee.department
                    }
                  />

                  <InfoRow
                    label={organizationText(
                      "position",
                      organizationLanguage,
                    )}
                    value={
                      organizationLanguage ===
                      "cn"
                        ? selectedEmployee.positionCn
                        : selectedEmployee.position
                    }
                  />

                  {isGeneralManagerPositionName(selectedEmployee.position) ? null : (
                    <InfoRow
                      label={organizationText(
                        "manager",
                        organizationLanguage,
                      )}
                      value={managerName(
                        selectedEmployee,
                      )}
                    />
                  )}

                  <InfoRow
                    label={organizationText(
                      "location",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.location
                    }
                  />
                </ProfileSection>

                <ProfileSection
                  title={organizationText(
                    "employmentInformation",
                    organizationLanguage,
                  )}
                  icon="💼"
                >
                  <InfoRow
                    label={organizationText(
                      "employmentType",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.employmentType
                    }
                  />

                  <InfoRow
                    label={organizationText(
                      "joinDate",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.joinDate ||
                      "—"
                    }
                  />

                  <InfoRow
                    label={organizationText(
                      "status",
                      organizationLanguage,
                    )}
                    value={
                      selectedEmployee.status
                    }
                  />
                </ProfileSection>

                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      openEditForm(
                        selectedEmployee,
                      );

                      setSelectedEmployee(
                        null,
                      );
                    }}
                    className="rounded-md bg-cyan-500 px-4 py-2.5 text-[11px] font-semibold text-white transition hover:bg-cyan-400"
                  >
                    {organizationText(
                      "edit",
                      organizationLanguage,
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => requestDeleteEmployee(selectedEmployee)}
                    className="rounded-md border border-rose-400/20 px-4 py-2.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/10 dark:text-rose-300"
                  >
                    {organizationText("deleteEmployee", organizationLanguage)}
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* =================================================
            ADD / EDIT MODAL
        ================================================= */}

        {showForm && (() => {
          const selectedPositionName =
            positions.find((position) => String(position.id) === form.positionId)?.name_en ?? null;
          const supervisorCandidates = employees.filter(
            (employee) =>
              employee.id !== Number(form.userId) &&
              isEligibleSupervisorCandidate(employee, selectedPositionName, form.department),
          );
          const supervisor = supervisorCandidates.find(
            (employee) => employee.id === Number(form.managerId),
          );
          const selectedSupervisorName = supervisor
            ? organizationLanguage === "cn"
              ? supervisor.nameCn || supervisor.name
              : supervisor.name
            : "";
          return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-5">
            <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_24px_70px_rgba(15,23,42,0.28)]">
              {/* HEADER */}
              <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-500 dark:text-cyan-300">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2"/>
                      <path d="M19 8v6M22 11h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-[13px] font-bold leading-tight text-text">
                      {editingEmployee
                        ? organizationText("edit", organizationLanguage)
                        : organizationText("newEmployee", organizationLanguage)}
                    </h2>
                    <p className="mt-0.5 truncate text-[9px] text-text-dim">
                      {organizationLanguage === "cn"
                        ? "维护员工组织信息"
                        : "Maintain employee organization details"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg text-text-dim transition hover:bg-surface-hover hover:text-text"
                  aria-label={organizationText("close", organizationLanguage)}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>

              {/* BODY */}
              <div className="overflow-y-auto px-5 py-4">
                <div className="space-y-5">
                  {/* PERSONAL */}
                  <section>
                    <AssignSectionHeading
                      tone="violet"
                      icon="person"
                      title={organizationText("personalInformation", organizationLanguage)}
                      description={organizationLanguage === "cn" ? "员工身份" : "Employee identity"}
                    />

                    <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
                      {!editingEmployee && (
                        <div className="md:col-span-2">
                          <FormField
                            label={organizationText("selectEmployee", organizationLanguage)}
                            required
                          >
                            <CompactSelect
                              value={form.userId}
                              onChange={handleUserSelect}
                              placeholder={organizationText("selectEmployeePlaceholder", organizationLanguage)}
                              leading={<SearchGlyph />}
                              options={availableEmployees.map((employee) => ({
                                value: String(employee.id),
                                label: `${employee.employeeId} — ${employee.name}`,
                              }))}
                            />
                          </FormField>
                        </div>
                      )}

                      <FormField label={organizationText("fullName", organizationLanguage)}>
                        <div className="compact-readonly-control">
                          {form.name || "—"}
                        </div>
                      </FormField>

                      <FormField label={organizationText("chineseName", organizationLanguage)}>
                        <div className="compact-readonly-control">
                          {form.nameCn || "—"}
                        </div>
                      </FormField>

                      <FormField label={organizationText("employeeId", organizationLanguage)}>
                        <div className="compact-readonly-control">
                          {form.employeeId || "—"}
                        </div>
                      </FormField>

                      <FormField label={organizationText("department", organizationLanguage)}>
                        <div className="compact-readonly-control">
                          {organizationLanguage === "cn"
                            ? (() => {
                                const employee = employees.find(
                                  (item) => item.id === Number(form.userId),
                                );
                                const value = employee?.departmentCn || form.department;
                                return !value || value === "—" ? "直属部门" : value;
                              })()
                            : !form.department || form.department === "—"
                              ? "Department"
                              : form.department}
                        </div>
                      </FormField>
                    </div>
                  </section>

                  <div className="h-px bg-border-subtle" />

                  {/* ORGANIZATION */}
                  <section>
                    <AssignSectionHeading
                      tone="cyan"
                      icon="building"
                      title={organizationText("organizationInformation", organizationLanguage)}
                      description={organizationLanguage === "cn" ? "组织与汇报关系" : "Work structure and reporting line"}
                    />

                    <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
                      <FormField
                        label={organizationText("position", organizationLanguage)}
                        required
                      >
                        <CompactSelect
                          value={form.positionId}
                          onChange={applyPositionHierarchy}
                          placeholder={
                            loadingPositions
                              ? organizationText("loadingPositions", organizationLanguage)
                              : organizationText("selectPosition", organizationLanguage)
                          }
                          disabled={loadingPositions}
                          options={positions
                            .filter((position) =>
                              positionMatchesDivision(position, form.department),
                            )
                            .map((position) => ({
                            value: String(position.id),
                            label: positionName(position),
                          }))}
                        />
                      </FormField>

                      {isGeneralManagerPositionName(selectedPositionName) ? null : (
                        <FormField label={organizationText("manager", organizationLanguage)}>
                          <CompactSelect
                            value={form.managerId}
                            onChange={(value) =>
                              setForm((current) => ({
                                ...current,
                                managerId: value,
                              }))
                            }
                            placeholder={organizationText("noManager", organizationLanguage)}
                            leading={<SupervisorMark name={selectedSupervisorName} />}
                            options={supervisorCandidates.map((employee) => ({
                                value: String(employee.id),
                                label: `${employee.employeeId} — ${organizationLanguage === "cn" ? employee.nameCn || employee.name : employee.name}`,
                              }))}
                          />
                        </FormField>
                      )}

                      <FormField label={organizationText("location", organizationLanguage)}>
                        <input
                          value={form.location}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              location: event.target.value,
                            }))
                          }
                          className="organization-input assign-field compact-form-control rounded-lg"
                          placeholder="Head Office / Site A / Plant 1"
                        />
                      </FormField>
                    </div>
                  </section>

                  <div className="h-px bg-border-subtle" />

                  {/* EMPLOYMENT */}
                  <section>
                    <AssignSectionHeading
                      tone="amber"
                      icon="briefcase"
                      title={organizationText("employmentInformation", organizationLanguage)}
                      description={organizationLanguage === "cn" ? "雇佣信息" : "Employment details"}
                    />

                    <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
                      <div className="md:col-span-2">
                      <FormField label={organizationText("employmentType", organizationLanguage)}>
                        <CompactSelect
                          value={form.employmentType}
                          onChange={(value) =>
                            setForm((current) => ({
                              ...current,
                              employmentType: value as EmploymentType,
                            }))
                          }
                          options={[
                            "Permanent",
                            "Contract",
                            "Probation",
                            "Intern",
                            "Outsource",
                          ].map((value) => ({
                            value,
                            label: employmentTypeName(value as EmploymentType, organizationLanguage),
                          }))}
                        />
                      </FormField>
                      </div>

                      <FormField label={organizationText("joinDate", organizationLanguage)}>
                        <input
                          type="date"
                          value={form.joinDate}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              joinDate: event.target.value,
                            }))
                          }
                          className="organization-input assign-field compact-form-control rounded-lg"
                        />
                      </FormField>

                      <FormField label={organizationText("status", organizationLanguage)}>
                        <CompactSelect
                          value={form.status}
                          leading={<StatusDot status={form.status} />}
                          onChange={(value) =>
                            setForm((current) => ({
                              ...current,
                              status: value as EmployeeStatus,
                            }))
                          }
                          options={["Active", "Inactive"].map((value) => ({
                            value,
                            label: employmentStatusName(value as EmployeeStatus, organizationLanguage),
                          }))}
                        />
                      </FormField>
                    </div>
                  </section>

                  <div className="h-px bg-border-subtle" />

                  <section>
                    <AssignSectionHeading
                      tone="cyan"
                      icon="building"
                      title={organizationLanguage === "cn" ? "设置" : "Settings"}
                      description={
                        organizationLanguage === "cn"
                          ? "出勤、排班与显示"
                          : "Schedule, attendance, and visibility"
                      }
                    />
                    <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
                      {(
                        [
                          [
                            "includeInSchedule",
                            organizationLanguage === "cn" ? "参加排班" : "Include in schedule",
                          ],
                          [
                            "includeInAttendance",
                            organizationLanguage === "cn" ? "参加考勤" : "Include in attendance",
                          ],
                          [
                            "showInOrgChart",
                            organizationLanguage === "cn" ? "显示在组织图" : "Show in org chart",
                          ],
                          [
                            "showInDirectory",
                            organizationLanguage === "cn" ? "显示在员工目录" : "Show in directory",
                          ],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-[11px] text-text"
                        >
                          <input
                            type="checkbox"
                            checked={form[key]}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                [key]: event.target.checked,
                              }))
                            }
                            className="size-3.5 accent-cyan-500"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </section>
                </div>
              </div>

              {/* FOOTER */}
              <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-3">
                <p className="text-[8px] text-text-dim">
                  {organizationLanguage === "cn" ? "* 必填字段" : "* Required fields"}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    disabled={saving}
                    className="rounded-lg border border-border bg-surface px-3.5 py-2 text-[10px] font-semibold text-text-muted transition hover:bg-surface-hover hover:text-text disabled:opacity-50"
                  >
                    {organizationText("cancel", organizationLanguage)}
                  </button>

                  <button
                    type="button"
                    onClick={() => void saveEmployee()}
                    disabled={saving || !form.userId || !form.positionId}
                    className="rounded-lg bg-cyan-500 px-4 py-2 text-[10px] font-bold text-white transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving
                      ? "..."
                      : organizationText("saveEmployee", organizationLanguage)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
        })()}
      </div>
    
    </OrganizationGate>
  );
}

/* =========================================================
   ASSIGN FORM CHROME
========================================================= */

function AssignSectionHeading({
  tone,
  icon,
  title,
  description,
}: {
  tone: "violet" | "cyan" | "amber";
  icon: "person" | "building" | "briefcase";
  title: string;
  description: string;
}) {
  const toneClass = {
    violet: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  }[tone];

  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className={`flex size-8 items-center justify-center rounded-lg ${toneClass}`}>
        {icon === "person" ? <PersonGlyph /> : icon === "building" ? <BuildingGlyph /> : <BriefcaseGlyph />}
      </span>
      <div>
        <h3 className="text-[12px] font-bold text-text">{title}</h3>
        <p className="text-[9px] text-text-dim">{description}</p>
      </div>
    </div>
  );
}

function PersonGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5.5 19c.8-3 3-4.5 6.5-4.5s5.7 1.5 6.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function BuildingGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 20h16M6 20V6.5A1.5 1.5 0 0 1 7.5 5h9A1.5 1.5 0 0 1 18 6.5V20" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 9h2M13 9h2M9 13h2M13 13h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function BriefcaseGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="7" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SearchGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 text-text-dim">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 16.5 20 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function StatusDot({ status }: { status: EmployeeStatus }) {
  const color = {
    Active: "bg-emerald-500",
    "On Leave": "bg-amber-500",
    Inactive: "bg-slate-400",
    Resigned: "bg-rose-500",
  }[status];
  return <span className={`size-2 shrink-0 rounded-full ${color}`} aria-hidden="true" />;
}

function SupervisorMark({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[8px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
      {initials || (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M6 19c.7-2.6 2.8-4 6-4s5.3 1.4 6 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

/* =========================================================
   COMPACT SELECT
========================================================= */

type CompactSelectOption = {
  value: string;
  label: string;
};

function CompactSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  disabled = false,
  leading,
}: {
  value: string;
  onChange: (value: string) => void;
  options: CompactSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  leading?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  const selected = options.find((option) => option.value === value);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="organization-input assign-field compact-form-control flex w-full items-center justify-between gap-3 rounded-lg text-left disabled:cursor-not-allowed disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leading}
          <span className={`truncate text-text ${selected ? "font-semibold" : "font-normal"}`}>
            {selected?.label ?? placeholder}
          </span>
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 text-text-dim transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        >
          <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-[100] max-h-52 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-[0_14px_30px_rgba(0,0,0,0.28)]"
        >
          <button
            type="button"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className={`flex w-full items-center rounded-md px-2.5 py-2 text-left text-[10px] transition ${
              !value
                ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300"
                : "text-text-muted hover:bg-surface-hover hover:text-text"
            }`}
          >
            {placeholder}
          </button>

          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={`flex w-full items-center rounded-md px-2.5 py-2 text-left text-[10px] transition ${
                option.value === value
                  ? "bg-cyan-500/10 font-semibold text-cyan-600 dark:text-cyan-300"
                  : "text-text hover:bg-surface-hover"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   KPI
========================================================= */

function KpiIcon({ name }: { name: "people" | "check" | "clock" | "grid" | "plus" }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true as const,
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  if (name === "people") {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 18.5c.7-2.6 2.8-4 5.5-4s4.8 1.4 5.5 4" />
        <circle cx="17" cy="9" r="2.2" />
        <path d="M16.2 14.2c2 .4 3.4 1.6 4.3 4.3" />
      </svg>
    );
  }

  if (name === "check") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.2 11 14.7 15.8 9.5" />
      </svg>
    );
  }

  if (name === "clock") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8.5V12l2.5 1.8" />
      </svg>
    );
  }

  if (name === "grid") {
    return (
      <svg {...common}>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M12 5.5v13M5.5 12h13" />
    </svg>
  );
}

function KpiCard({
  title,
  value,
  icon,
  tone,
}: {
  title: string;
  value: number;
  icon: "people" | "check" | "clock" | "grid" | "plus";
  tone: "cyan" | "green" | "amber" | "purple";
}) {
  const styles = {
    cyan: {
      card: "border-cyan-400/30 bg-cyan-500/[0.08]",
      icon: "bg-cyan-100 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-100",
    },
    green: {
      card: "border-emerald-400/30 bg-emerald-500/[0.08]",
      icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-100",
    },
    amber: {
      card: "border-amber-400/30 bg-amber-500/[0.10]",
      icon: "bg-amber-100 text-amber-700 dark:bg-amber-400/20 dark:text-amber-100",
    },
    purple: {
      card: "border-violet-400/30 bg-violet-500/[0.08]",
      icon: "bg-violet-100 text-violet-700 dark:bg-violet-400/20 dark:text-violet-100",
    },
  }[tone];

  return (
    <div className={`rounded-xl border p-4 shadow-sm ${styles.card}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wide text-text-dim">
            {title}
          </p>
          <p className="mt-1 text-lg font-black text-text">
            {value}
          </p>
        </div>
        <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${styles.icon}`}>
          <KpiIcon name={icon} />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   AVATAR
========================================================= */

function departmentTone(department: string): "it" | "mes" | "logistics" | "neutral" {
  const value = department.trim().toLowerCase();
  if (value === "it" || value.includes("infrastructure")) return "it";
  if (value === "mes") return "mes";
  if (value.includes("logistic")) return "logistics";
  return "neutral";
}

function getDepartmentColor(department: string): string {
  const tone = departmentTone(department);
  if (tone === "it") return "#0891B2";
  if (tone === "mes") return "#7C3AED";
  if (tone === "logistics") return "#D97706";
  return "#64748B";
}

function getDepartmentBorderColor(department: string): string {
  const tone = departmentTone(department);
  if (tone === "it") return "rgba(8, 145, 178, 0.45)";
  if (tone === "mes") return "rgba(124, 58, 237, 0.45)";
  if (tone === "logistics") return "rgba(180, 83, 9, 0.45)";
  return "rgba(100, 116, 139, 0.4)";
}

function getDepartmentFill(department: string): string {
  const tone = departmentTone(department);
  if (tone === "it") return "rgba(8, 145, 178, 0.12)";
  if (tone === "mes") return "rgba(124, 58, 237, 0.12)";
  if (tone === "logistics") return "rgba(180, 83, 9, 0.12)";
  return "rgba(100, 116, 139, 0.12)";
}

function DepartmentBadge({ department }: { department: string }) {
  const tone = departmentTone(department);
  const style = {
    it: "border-cyan-400/40 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200",
    mes: "border-violet-400/40 bg-violet-500/10 text-violet-800 dark:text-violet-200",
    logistics: "border-amber-400/40 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    neutral: "border-border bg-surface-hover text-text-muted",
  }[tone];

  return (
    <span className={`dept-${tone} rounded-full border px-1.5 py-0.5 text-[7px] font-semibold ${style}`}>
      {department}
    </span>
  );
}

function Avatar({
  name,
  department = "",
  large = false,
}: {
  name: string;
  department?: string;
  large?: boolean;
}) {
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .map(
        (item) =>
          item[0],
      )
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <div
      className={[
        "flex shrink-0 items-center justify-center rounded-full border-2 bg-transparent font-semibold",

        large
          ? "size-16 text-base"
          : "size-9 text-[9px]",
      ].join(" ")}
      style={{
        color: getDepartmentColor(department),
        borderColor: getDepartmentBorderColor(department),
        backgroundColor: getDepartmentFill(department),
      }}
    >
      {initials}
    </div>
  );
}

/* =========================================================
   STATUS
========================================================= */

function employmentStatusName(
  status: EmployeeStatus,
  language: OrganizationLanguage,
): string {
  const names: Record<
    EmployeeStatus,
    [string, string]
  > = {
    Active: ["Active", "在职"],
    "On Leave": ["On Leave", "休假"],
    Inactive: ["Inactive", "停用"],
    Resigned: ["Resigned", "离职"],
  };

  return names[status][language === "cn" ? 1 : 0];
}

function StatusBadge({
  status,
  language,
}: {
  status: EmployeeStatus;
  language: OrganizationLanguage;
}) {
  const config = {
    Active: {
      dot: "bg-emerald-400",

      style:
        "status-active border-emerald-400/20 bg-emerald-500 text-white",
    },

    "On Leave": {
      dot: "bg-amber-400",

      style:
        "status-on-leave border-amber-400/20 bg-amber-500 text-white",
    },

    Inactive: {
      dot: "bg-zinc-400",

      style:
        "status-inactive border-zinc-400/20 bg-zinc-500 text-white",
    },

    Resigned: {
      dot: "bg-rose-400",

      style:
        "status-resigned border-rose-400/20 bg-rose-500 text-white",
    },
  }[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-medium ${config.style}`}
    >
      <span
        className={`size-1.5 rounded-full ${config.dot}`}
      />

      {employmentStatusName(status, language)}
    </span>
  );
}

/* =========================================================
   TYPE
========================================================= */

function employmentTypeName(
  type: EmploymentType,
  language: OrganizationLanguage,
): string {
  const names: Record<
    EmploymentType,
    [string, string]
  > = {
    Permanent: ["Permanent", "正式员工"],
    Contract: ["Contract", "合同员工"],
    Probation: ["Probation", "试用期员工"],
    Intern: ["Intern", "实习生"],
    Outsource: ["Outsource", "外包员工"],
  };

  return names[type][language === "cn" ? 1 : 0];
}

/* =========================================================
   PROFILE SECTION
========================================================= */

function ProfileSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 rounded-xl border border-border bg-bg/20 p-4">
      <div className="mb-4 flex items-center gap-2">
        <span>{icon}</span>

        <h3 className="text-[11px] font-semibold text-text">
          {title}
        </h3>
      </div>

      <div className="space-y-3">
        {children}
      </div>
    </section>
  );
}

/* =========================================================
   INFO ROW
========================================================= */

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-5 border-b border-border-subtle pb-2.5 last:border-0 last:pb-0">
      <span className="text-[9px] text-text-dim">
        {label}
      </span>

      <span className="max-w-[65%] text-right text-[11px] text-text">
        {value || "—"}
      </span>
    </div>
  );
}

/* =========================================================
   FORM FIELD
========================================================= */

function FormField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="mb-1.5 text-[9px] font-medium text-text-muted">
        {label}

        {required && (
          <span className="ml-1 text-rose-400">
            *
          </span>
        )}
      </div>

      {children}
    </label>
  );
}