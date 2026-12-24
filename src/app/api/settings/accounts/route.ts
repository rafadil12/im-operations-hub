import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  canAssignPrivilegedRoles,
  generateTemporaryPassword,
  hashPassword,
  isGuestRoleName,
  isProtectedAccountEmployeeNo,
  isProtectedRoleName,
  loadPermissionsForRole,
  MIN_PASSWORD_LENGTH,
  PERMISSIONS,
  permissionsIncludeAdminManage,
  requirePermission,
} from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { recordLogsCenter, suppressLogsCenter } from "@/lib/logs-center/record";
import type { RemarkChange } from "@/lib/logs-center/renderRemark";
import {
  applyStaffReplacement,
  resolveAndValidateManagerId,
} from "@/lib/organization/approvalChain";

function parseOptionalInt(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

function parseOptionalText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function parseDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const text = String(value).trim();
  return text || null;
}

function parseFlag(value: unknown, fallback = true): number {
  if (value === undefined || value === null || value === "") return fallback ? 1 : 0;
  if (value === true || value === 1 || value === "1") return 1;
  if (value === false || value === 0 || value === "0") return 0;
  return fallback ? 1 : 0;
}

async function roleIsPrivileged(roleId: number): Promise<boolean> {
  const roles = await query<RowDataPacket[]>("SELECT name FROM access_roles WHERE id = ? LIMIT 1", [
    roleId,
  ]);
  const name = roles[0]?.name;
  if (typeof name !== "string") return false;
  if (isProtectedRoleName(name) || name === "admin") return true;
  const permissions = await loadPermissionsForRole(roleId);
  return permissionsIncludeAdminManage(permissions);
}

export async function GET() {
  const gate = await requirePermission(PERMISSIONS.adminAccountsManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT
         su.id,
         su.user_id,
         su.is_active,
         su.role_id,
         u.employee_no,
         u.name_en,
         u.name_cn,
         u.division_id,
         d.name_en AS division_name_en,
         d.name_cn AS division_name_cn,
         r.name AS role_name
       FROM system_users su
       INNER JOIN users u ON u.id = su.user_id
       LEFT JOIN access_roles r ON r.id = su.role_id
       LEFT JOIN divisions d ON d.id = u.division_id
       ORDER BY u.employee_no`
    );

    const callerIsSuperAdmin = isProtectedAccountEmployeeNo(gate.account?.employeeId);
    const visible = rows.filter((r) => {
      if (callerIsSuperAdmin) return true;
      return !isProtectedAccountEmployeeNo(r.employee_no as string | null);
    });

    const divisions = await query<RowDataPacket[]>(
      "SELECT id, name_en, name_cn FROM divisions ORDER BY name_en"
    );

    return NextResponse.json({
      rows: visible.map((r) => ({
        id: Number(r.id),
        userId: Number(r.user_id),
        employeeNo: (r.employee_no as string | null) ?? null,
        nameEn: (r.name_en as string | null) ?? null,
        nameCn: (r.name_cn as string | null) ?? null,
        divisionId: r.division_id == null ? null : Number(r.division_id),
        divisionNameEn: (r.division_name_en as string | null) ?? null,
        divisionNameCn: (r.division_name_cn as string | null) ?? null,
        isActive: Boolean(r.is_active),
        roleId: r.role_id != null ? Number(r.role_id) : null,
        roleName: (r.role_name as string | null) ?? null,
      })),
      divisions: divisions.map((d) => ({
        id: Number(d.id),
        nameEn: (d.name_en as string | null) ?? null,
        nameCn: (d.name_cn as string | null) ?? null,
      })),
    });
  } catch (error) {
    console.error("GET /api/settings/accounts failed", error);
    return NextResponse.json({ error: "Failed to load accounts." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.adminAccountsManage);
  if (gate instanceof NextResponse) return gate;
  if (!gate.session || !gate.account) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const employeeNo = body.employee_no?.toString().trim() ?? "";
    const nameEn = body.name_en?.toString().trim() || null;
    const nameCn = body.name_cn?.toString().trim() || null;
    const divisionId =
      body.division_id === null || body.division_id === "" || body.division_id === undefined
        ? null
        : Number(body.division_id);
    const roleId =
      body.role_id === null || body.role_id === "" || body.role_id === undefined
        ? null
        : Number(body.role_id);
    // Create always starts active; Login Account Active is edit-only in the UI.
    const isActive = body.is_active === undefined ? true : Boolean(body.is_active);
    const isDailyOperationPic = Boolean(body.is_daily_operation_pic);
    const generateTemp = Boolean(body.generate_temporary_password);
    const newPassword = typeof body.password === "string" ? body.password : "";
    const confirmPassword =
      typeof body.confirm_password === "string" ? body.confirm_password : undefined;
    const createEmployee =
      body.create_employee === undefined ? true : Boolean(body.create_employee);
    const positionId = parseOptionalInt(body.position_id);
    const requestedManagerId =
      body.manager_id === undefined ? undefined : parseOptionalInt(body.manager_id);
    const employmentType = parseOptionalText(body.employment_type) || "Permanent";
    const employmentStatus = parseOptionalText(body.employment_status) || "Active";
    const joinDate = parseDate(body.join_date);
    const workLocation = parseOptionalText(body.work_location);
    const includeInSchedule = parseFlag(body.include_in_schedule, true);
    const includeInAttendance = parseFlag(body.include_in_attendance, true);
    const showInOrgChart = parseFlag(body.show_in_org_chart, true);
    const showInDirectory = parseFlag(body.show_in_directory, true);

    if (!employeeNo) {
      return NextResponse.json({ error: "Employee ID is required." }, { status: 400 });
    }
    if (isProtectedAccountEmployeeNo(employeeNo)) {
      return NextResponse.json({ error: "That Employee ID is reserved." }, { status: 400 });
    }
    if (!nameEn || !nameCn) {
      return NextResponse.json({ error: "Full name and Chinese name are required." }, { status: 400 });
    }
    if (divisionId !== null && Number.isNaN(divisionId)) {
      return NextResponse.json({ error: "Invalid division id." }, { status: 400 });
    }
    if (roleId !== null && Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id." }, { status: 400 });
    }

    if (generateTemp && newPassword.length > 0) {
      return NextResponse.json(
        {
          error: "Provide either a manual password or generate_temporary_password, not both.",
        },
        { status: 400 }
      );
    }

    let passwordToSet: string;
    if (generateTemp) {
      passwordToSet = generateTemporaryPassword();
    } else {
      if (!newPassword) {
        return NextResponse.json({ error: "Password is required." }, { status: 400 });
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: "New password and confirmation do not match." },
          { status: 400 }
        );
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        return NextResponse.json(
          {
            error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
          },
          { status: 400 }
        );
      }
      passwordToSet = newPassword;
    }

    let assignedRoleName: string | null = null;
    if (roleId !== null) {
      const roles = await query<RowDataPacket[]>(
        "SELECT id, name FROM access_roles WHERE id = ? LIMIT 1",
        [roleId]
      );
      if (!roles[0]) {
        return NextResponse.json({ error: "Role not found." }, { status: 404 });
      }
      const roleName = String(roles[0].name ?? "");
      assignedRoleName = roleName;
      if (isProtectedRoleName(roleName)) {
        return NextResponse.json(
          { error: "The Super Admin role cannot be assigned." },
          { status: 400 }
        );
      }
      if (isGuestRoleName(roleName)) {
        return NextResponse.json(
          { error: "The guest role cannot be assigned to login accounts." },
          { status: 400 }
        );
      }
      if ((await roleIsPrivileged(roleId)) && !canAssignPrivilegedRoles(gate.account)) {
        return NextResponse.json(
          {
            error: "Assigning admin or privileged roles requires roles-manage permission.",
          },
          { status: 403 }
        );
      }
    }

    if (divisionId !== null) {
      const divisions = await query<RowDataPacket[]>(
        "SELECT id FROM divisions WHERE id = ? LIMIT 1",
        [divisionId]
      );
      if (!divisions[0]) {
        return NextResponse.json({ error: "Division not found." }, { status: 404 });
      }
    }

    if (isDailyOperationPic && !isActive) {
      return NextResponse.json(
        { error: "Inactive accounts cannot be assigned as PIC." },
        { status: 400 }
      );
    }

    const existing = await query<RowDataPacket[]>(
      "SELECT id FROM users WHERE employee_no = ? LIMIT 1",
      [employeeNo]
    );
    if (existing[0]) {
      return NextResponse.json({ error: "Employee ID already exists." }, { status: 409 });
    }

    let managerId: number | null = null;
    if (createEmployee) {
      if (positionId !== null) {
        const positions = await query<RowDataPacket[]>(
          "SELECT id FROM positions WHERE id = ? LIMIT 1",
          [positionId]
        );
        if (!positions[0]) {
          return NextResponse.json({ error: "Position not found." }, { status: 404 });
        }
      }
      // Manager validation needs a provisional user id; resolve after insert inside txn
      // using a temp check when manager is explicitly set against self (impossible on create).
      if (requestedManagerId !== undefined && requestedManagerId !== null) {
        const managers = await query<RowDataPacket[]>(
          "SELECT id, employee_no FROM users WHERE id = ? LIMIT 1",
          [requestedManagerId]
        );
        if (!managers[0]) {
          return NextResponse.json({ error: "Manager not found." }, { status: 400 });
        }
        if (String(managers[0].employee_no) === "SUPERADMIN") {
          return NextResponse.json(
            { error: "SUPERADMIN cannot be an organization manager." },
            { status: 400 }
          );
        }
      }
    }

    const passwordHash = await hashPassword(passwordToSet);
    const created = await suppressLogsCenter(() =>
      withTransaction(async (conn) => {
        const [userResult] = await conn.execute(
          "INSERT INTO users (employee_no, name_cn, name_en, division_id) VALUES (?, ?, ?, ?)",
          [employeeNo, nameCn, nameEn, divisionId]
        );
        const userId = Number((userResult as { insertId: number }).insertId);
        const [accountResult] = await conn.execute(
          `INSERT INTO system_users
             (user_id, password_hash, is_active, role_id, session_version, is_daily_operation_pic)
           VALUES (?, ?, ?, ?, 1, ?)`,
          [userId, passwordHash, isActive ? 1 : 0, roleId, isDailyOperationPic ? 1 : 0]
        );

        if (createEmployee) {
          managerId = await resolveAndValidateManagerId({
            userId,
            positionId,
            requestedManagerId,
          });
          if (managerId === userId) {
            throw new Error("Employee cannot be their own manager.");
          }
          await conn.execute(
            `INSERT INTO employee_organization (
               user_id, position_id, manager_id, employment_type, employment_status,
               join_date, work_location, team_name,
               include_in_schedule, include_in_attendance, show_in_org_chart, show_in_directory
             ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
            [
              userId,
              positionId,
              managerId,
              employmentType,
              employmentStatus,
              joinDate,
              workLocation,
              includeInSchedule,
              includeInAttendance,
              showInOrgChart,
              showInDirectory,
            ]
          );
        }

        return {
          id: Number((accountResult as { insertId: number }).insertId),
          userId,
        };
      })
    );

    if (createEmployee) {
      await applyStaffReplacement(created.userId, null);
    }

    const changes: RemarkChange[] = [{ field: "name", to: nameEn, toCn: nameCn }];
    if (assignedRoleName) changes.push({ field: "role", to: assignedRoleName });
    if (isDailyOperationPic) changes.push({ field: "pic", to: "assigned" });
    if (createEmployee) changes.push({ field: "employee", to: "created" });
    await recordLogsCenter({
      module: "settings",
      action: "create",
      objectType: "account",
      objectRef: employeeNo,
      changes,
    });

    return NextResponse.json(
      generateTemp
        ? { ok: true, id: created.id, userId: created.userId, temporaryPassword: passwordToSet }
        : { ok: true, id: created.id, userId: created.userId },
      { status: 201 }
    );
  } catch (error) {
    const errno = (error as { errno?: number }).errno;
    if (errno === 1062) {
      return NextResponse.json({ error: "Employee ID already exists." }, { status: 409 });
    }
    if (error instanceof Error && /manager|position|reporting cycle/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("POST /api/settings/accounts failed", error);
    return NextResponse.json({ error: "Failed to create account." }, { status: 500 });
  }
}
