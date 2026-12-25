import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  canAssignPrivilegedRoles,
  generateTemporaryPassword,
  isGuestRoleName,
  isProtectedAccountEmployeeNo,
  isProtectedRoleName,
  loadPermissionsForRole,
  MIN_PASSWORD_LENGTH,
  PERMISSIONS,
  permissionsIncludeAdminManage,
  requirePermission,
  resetPassword,
} from "@/lib/auth";
import { execute, query, withTransaction } from "@/lib/db";
import { recordLogsCenter, suppressLogsCenter } from "@/lib/logs-center/record";
import type { RemarkChange } from "@/lib/logs-center/renderRemark";
import {
  isDateOnly,
  isStatusReason,
  STATUS_REASON_LABELS,
  type StatusReason,
} from "@/lib/organization/employmentEnd";
import { purgeAfterAttendanceEnd } from "@/lib/organization/employmentEndService";

type Ctx = { params: Promise<{ id: string }> };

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

export async function PUT(request: NextRequest, context: Ctx) {
  const gate = await requirePermission(PERMISSIONS.adminAccountsManage);
  if (gate instanceof NextResponse) return gate;
  if (!gate.session || !gate.account) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id) {
      return NextResponse.json({ error: "Invalid account id." }, { status: 400 });
    }

    const body = await request.json();
    const roleId =
      body.role_id === null || body.role_id === "" || body.role_id === undefined
        ? null
        : Number(body.role_id);
    const isActive = body.is_active === undefined ? undefined : Boolean(body.is_active);
    const picProvided = Object.prototype.hasOwnProperty.call(body, "is_daily_operation_pic");
    const isDailyOperationPic = picProvided ? Boolean(body.is_daily_operation_pic) : undefined;
    const generateTemp = Boolean(body.generate_temporary_password);
    const newPassword = typeof body.password === "string" ? body.password : undefined;
    const confirmPassword =
      typeof body.confirm_password === "string" ? body.confirm_password : undefined;

    if (roleId !== null && Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id." }, { status: 400 });
    }

    if (generateTemp && newPassword !== undefined && newPassword.length > 0) {
      return NextResponse.json(
        {
          error: "Provide either a manual password or generate_temporary_password, not both.",
        },
        { status: 400 }
      );
    }

    if (!generateTemp && newPassword !== undefined && newPassword.length > 0) {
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
    }

    if (roleId !== null) {
      const roles = await query<RowDataPacket[]>("SELECT id FROM access_roles WHERE id = ? LIMIT 1", [
        roleId,
      ]);
      if (!roles[0]) {
        return NextResponse.json({ error: "Role not found." }, { status: 404 });
      }
    }

    const divisionProvided = Object.prototype.hasOwnProperty.call(body, "division_id");
    const divisionId =
      !divisionProvided || body.division_id === null || body.division_id === ""
        ? null
        : Number(body.division_id);
    if (divisionProvided && divisionId !== null && Number.isNaN(divisionId)) {
      return NextResponse.json({ error: "Invalid division id." }, { status: 400 });
    }
    if (divisionProvided && divisionId !== null) {
      const divisions = await query<RowDataPacket[]>(
        "SELECT id FROM divisions WHERE id = ? LIMIT 1",
        [divisionId]
      );
      if (!divisions[0]) {
        return NextResponse.json({ error: "Division not found." }, { status: 404 });
      }
    }

    const nameEnProvided = Object.prototype.hasOwnProperty.call(body, "name_en");
    const nameCnProvided = Object.prototype.hasOwnProperty.call(body, "name_cn");
    const nextNameEn = nameEnProvided
      ? body.name_en == null || body.name_en === ""
        ? null
        : String(body.name_en).trim() || null
      : undefined;
    const nextNameCn = nameCnProvided
      ? body.name_cn == null || body.name_cn === ""
        ? null
        : String(body.name_cn).trim() || null
      : undefined;

    const current = await query<RowDataPacket[]>(
      `SELECT su.id, su.user_id, su.role_id, su.is_active, su.is_daily_operation_pic,
              r.name AS role_name,
              u.employee_no, u.name_en, u.name_cn, u.division_id
       FROM system_users su
       LEFT JOIN access_roles r ON r.id = su.role_id
       LEFT JOIN users u ON u.id = su.user_id
       WHERE su.id = ?
       LIMIT 1`,
      [id]
    );
    if (!current[0]) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const beforeNameEn = (current[0].name_en as string | null) ?? null;
    const beforeNameCn = (current[0].name_cn as string | null) ?? null;
    const willUpdateNameEn = nameEnProvided && nextNameEn !== beforeNameEn;
    const willUpdateNameCn = nameCnProvided && nextNameCn !== beforeNameCn;
    if (nameCnProvided && !nextNameCn) {
      return NextResponse.json(
        { error: "Chinese name is required." },
        { status: 400 }
      );
    }
    if (willUpdateNameEn || willUpdateNameCn) {
      const effectiveEn = willUpdateNameEn ? nextNameEn! : beforeNameEn;
      const effectiveCn = willUpdateNameCn ? nextNameCn! : beforeNameCn;
      if (!effectiveEn && !effectiveCn) {
        return NextResponse.json({ error: "Name (EN or CN) is required." }, { status: 400 });
      }
    }

    const protectedAccount = isProtectedAccountEmployeeNo(current[0].employee_no as string | null);

    const wasAdmin = current[0].role_name === "admin";
    let nextIsAdmin = wasAdmin;
    if (roleId !== null) {
      const nextRole = await query<RowDataPacket[]>("SELECT name FROM access_roles WHERE id = ? LIMIT 1", [
        roleId,
      ]);
      nextIsAdmin = nextRole[0]?.name === "admin";
    } else if (roleId === null && body.role_id !== undefined) {
      nextIsAdmin = false;
    }

    const willUpdateRole = body.role_id !== undefined;
    if (willUpdateRole) {
      const currentRoleId =
        current[0].role_id === null || current[0].role_id === undefined
          ? null
          : Number(current[0].role_id);
      const roleChanged = currentRoleId !== roleId;

      if (roleChanged && protectedAccount) {
        return NextResponse.json(
          { error: "The Super Admin account role cannot be changed." },
          { status: 400 }
        );
      }

      if (roleChanged && roleId !== null) {
        const assignedRole = await query<RowDataPacket[]>(
          "SELECT name FROM access_roles WHERE id = ? LIMIT 1",
          [roleId]
        );
        if (isProtectedRoleName(assignedRole[0]?.name as string | undefined)) {
          return NextResponse.json(
            { error: "The Super Admin role cannot be assigned." },
            { status: 400 }
          );
        }
        if (isGuestRoleName(assignedRole[0]?.name as string | undefined)) {
          return NextResponse.json(
            { error: "The guest role cannot be assigned to login accounts." },
            { status: 400 }
          );
        }
      }

      if (roleChanged) {
        if (id === gate.session.systemUserId && !canAssignPrivilegedRoles(gate.account)) {
          return NextResponse.json({ error: "You cannot change your own role." }, { status: 403 });
        }

        const assigningPrivileged = roleId !== null ? await roleIsPrivileged(roleId) : false;
        if (assigningPrivileged && !canAssignPrivilegedRoles(gate.account)) {
          return NextResponse.json(
            {
              error: "Assigning admin or privileged roles requires roles-manage permission.",
            },
            { status: 403 }
          );
        }
      }
    }

    if (protectedAccount && isActive === false) {
      return NextResponse.json(
        { error: "The Super Admin account cannot be deactivated." },
        { status: 400 }
      );
    }

    if (wasAdmin && !nextIsAdmin) {
      const adminCount = await query<RowDataPacket[]>(
        `SELECT COUNT(*) AS c
         FROM system_users su
         INNER JOIN access_roles r ON r.id = su.role_id
         WHERE r.name = 'admin' AND su.is_active = 1`
      );
      if (Number(adminCount[0]?.c ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Cannot remove the last active admin." },
          { status: 409 }
        );
      }
    }

    if (wasAdmin && isActive === false) {
      const adminCount = await query<RowDataPacket[]>(
        `SELECT COUNT(*) AS c
         FROM system_users su
         INNER JOIN access_roles r ON r.id = su.role_id
         WHERE r.name = 'admin' AND su.is_active = 1`
      );
      if (Number(adminCount[0]?.c ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Cannot deactivate the last active admin." },
          { status: 409 }
        );
      }
    }

    const willUpdateActive = isActive !== undefined;
    const willResetPassword = generateTemp || (newPassword !== undefined && newPassword.length > 0);
    const currentDivisionId =
      current[0].division_id == null ? null : Number(current[0].division_id);
    const willUpdateDivision = divisionProvided && currentDivisionId !== divisionId;
    const beforePic = Number(current[0].is_daily_operation_pic) === 1;
    const nextIsActive = willUpdateActive ? Boolean(isActive) : Number(current[0].is_active) === 1;
    let nextPic = beforePic;
    if (picProvided) {
      nextPic = Boolean(isDailyOperationPic);
    }
    if (!nextIsActive) {
      nextPic = false;
    }
    if (nextPic && protectedAccount) {
      return NextResponse.json(
        { error: "The Super Admin account cannot be assigned as PIC." },
        { status: 400 }
      );
    }
    if (nextPic && !nextIsActive) {
      return NextResponse.json(
        { error: "Inactive accounts cannot be assigned as PIC." },
        { status: 400 }
      );
    }
    const willUpdatePic = beforePic !== nextPic;

    if (
      !willUpdateRole &&
      !willUpdateActive &&
      !willResetPassword &&
      !willUpdateDivision &&
      !willUpdatePic &&
      !willUpdateNameEn &&
      !willUpdateNameCn
    ) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    const beforeRole = (current[0].role_name as string | null)?.trim() || "";
    let nextRoleName = beforeRole;
    if (willUpdateRole) {
      if (roleId === null) {
        nextRoleName = "";
      } else {
        const named = await query<RowDataPacket[]>(
          "SELECT name FROM access_roles WHERE id = ? LIMIT 1",
          [roleId]
        );
        nextRoleName = String(named[0]?.name ?? "").trim();
      }
    }
    const beforeActive = Number(current[0].is_active) === 1;

    // Disabling an employee needs the last counted date and a fixed reason.
    const disablingEmployee =
      willUpdateActive && beforeActive && isActive === false && current[0].user_id != null;
    let attendanceEndDate: string | null = null;
    let statusReason: StatusReason | null = null;
    if (disablingEmployee) {
      const employeeRows = await query<RowDataPacket[]>(
        "SELECT id FROM employee_organization WHERE user_id = ? LIMIT 1",
        [current[0].user_id],
      );
      if (employeeRows[0]) {
        if (!isDateOnly(body.attendance_end_date)) {
          return NextResponse.json(
            { error: "Last working date (attendance_end_date) is required to disable an employee." },
            { status: 400 },
          );
        }
        if (!isStatusReason(body.status_reason)) {
          return NextResponse.json(
            { error: "A reason (status_reason) is required to disable an employee." },
            { status: 400 },
          );
        }
        attendanceEndDate = body.attendance_end_date;
        statusReason = body.status_reason;
      }
    }

    const changes: RemarkChange[] = [
      {
        field: "name",
        to: willUpdateNameEn ? nextNameEn! : beforeNameEn,
        toCn: willUpdateNameCn ? nextNameCn! : beforeNameCn,
      },
    ];
    if (willUpdateRole && beforeRole !== nextRoleName) {
      changes.push({
        field: "role",
        from: beforeRole || "none",
        fromCn: beforeRole || "无",
        to: nextRoleName || "none",
        toCn: nextRoleName || "无",
      });
    }
    if (willUpdateActive && isActive !== undefined && beforeActive !== isActive) {
      changes.push({
        field: "status",
        from: beforeActive ? "Active" : "Inactive",
        fromCn: beforeActive ? "启用" : "停用",
        to: isActive
          ? "Active"
          : statusReason && attendanceEndDate
            ? `Inactive (${STATUS_REASON_LABELS[statusReason].en}, last day ${attendanceEndDate})`
            : "Inactive",
        toCn: isActive
          ? "启用"
          : statusReason && attendanceEndDate
            ? `停用（${STATUS_REASON_LABELS[statusReason].cn}，最后工作日 ${attendanceEndDate}）`
            : "停用",
      });
    }
    if (willResetPassword) changes.push({ field: "password" });
    if (willUpdateDivision) {
      changes.push({
        field: "division",
        from: currentDivisionId == null ? "none" : String(currentDivisionId),
        to: divisionId == null ? "none" : String(divisionId),
      });
    }
    if (willUpdatePic) {
      changes.push({
        field: "pic",
        from: beforePic ? "assigned" : "unassigned",
        to: nextPic ? "assigned" : "unassigned",
      });
    }

    const saved = await suppressLogsCenter(async () => {
      if (current[0].user_id != null && (willUpdateDivision || willUpdateNameEn || willUpdateNameCn)) {
        const userSets: string[] = [];
        const userParams: unknown[] = [];
        if (willUpdateDivision) {
          userSets.push("division_id = ?");
          userParams.push(divisionId);
        }
        if (willUpdateNameEn) {
          userSets.push("name_en = ?");
          userParams.push(nextNameEn);
        }
        if (willUpdateNameCn) {
          userSets.push("name_cn = ?");
          userParams.push(nextNameCn);
        }
        userParams.push(current[0].user_id);
        await execute(`UPDATE users SET ${userSets.join(", ")} WHERE id = ?`, userParams);
      }

      const setParts: string[] = [];
      const setParams: unknown[] = [];
      if (willUpdateRole) {
        setParts.push("role_id = ?");
        setParams.push(roleId);
      }
      if (willUpdateActive) {
        setParts.push("is_active = ?");
        setParams.push(isActive ? 1 : 0);
      }
      if (willUpdatePic) {
        setParts.push("is_daily_operation_pic = ?");
        setParams.push(nextPic ? 1 : 0);
      }
      if (setParts.length) {
        setParts.push("session_version = COALESCE(session_version, 1) + 1");
        setParams.push(id);
        await execute(
          `UPDATE system_users
           SET ${setParts.join(", ")}
           WHERE id = ?`,
          setParams
        );
      }

      // Disable pulls the employee out of schedule, attendance, org chart and
      // directory, marks employment_status Inactive, and stores the last counted
      // date + reason. Rows after that date are removed; earlier history is kept.
      // Enable puts them back and clears the end date.
      if (willUpdateActive && beforeActive !== isActive && current[0].user_id != null) {
        const flag = isActive ? 1 : 0;
        const nextEmploymentStatus = isActive ? "Active" : "Inactive";
        await execute(
          `UPDATE employee_organization
           SET employment_status = ?,
               include_in_schedule = ?,
               include_in_attendance = ?,
               show_in_org_chart = ?,
               show_in_directory = ?,
               attendance_end_date = ?,
               status_reason = ?
           WHERE user_id = ?`,
          [
            nextEmploymentStatus,
            flag,
            flag,
            flag,
            flag,
            isActive ? null : attendanceEndDate,
            isActive ? null : statusReason,
            current[0].user_id,
          ]
        );
        if (!isActive && attendanceEndDate) {
          await purgeAfterAttendanceEnd(Number(current[0].user_id), attendanceEndDate);
        }
      }

      if (!willResetPassword) return { ok: true as const };
      const passwordToSet = generateTemp ? generateTemporaryPassword() : (newPassword as string);
      const ok = await resetPassword(id, passwordToSet);
      if (!ok) return { ok: false as const };
      return { ok: true as const, temporaryPassword: generateTemp ? passwordToSet : undefined };
    });
    if (!saved.ok) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    const temporaryPassword =
      "temporaryPassword" in saved ? saved.temporaryPassword : undefined;

    if (changes.some((change) => change.field !== "name")) {
      await recordLogsCenter({
        module: "settings",
        action: "update",
        objectType: "account",
        objectRef: (current[0].employee_no as string | null) ?? String(id),
        changes,
      });
    }

    return NextResponse.json(temporaryPassword ? { ok: true, temporaryPassword } : { ok: true });
  } catch (error) {
    console.error("PUT /api/settings/accounts/[id] failed", error);
    return NextResponse.json({ error: "Failed to update account." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const gate = await requirePermission(PERMISSIONS.adminAccountsManage);
  if (gate instanceof NextResponse) return gate;
  if (!gate.session || !gate.account) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id) {
      return NextResponse.json({ error: "Invalid account id." }, { status: 400 });
    }

    const current = await query<RowDataPacket[]>(
      `SELECT su.id, su.user_id, su.is_active, r.name AS role_name,
              u.employee_no, u.name_en, u.name_cn
       FROM system_users su
       LEFT JOIN access_roles r ON r.id = su.role_id
       LEFT JOIN users u ON u.id = su.user_id
       WHERE su.id = ?
       LIMIT 1`,
      [id]
    );
    if (!current[0]) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const employeeNo = current[0].employee_no as string | null;
    const userId = Number(current[0].user_id);
    const roleName = current[0].role_name as string | null;

    if (isProtectedAccountEmployeeNo(employeeNo)) {
      return NextResponse.json(
        { error: "The Super Admin account cannot be deleted." },
        { status: 400 }
      );
    }

    if (id === gate.session.systemUserId) {
      return NextResponse.json({ error: "You cannot delete your own account." }, { status: 403 });
    }

    if (roleName === "admin" && Number(current[0].is_active) === 1) {
      const adminCount = await query<RowDataPacket[]>(
        `SELECT COUNT(*) AS c
         FROM system_users su
         INNER JOIN access_roles r ON r.id = su.role_id
         WHERE r.name = 'admin' AND su.is_active = 1`
      );
      if (Number(adminCount[0]?.c ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Cannot delete the last active admin." },
          { status: 409 }
        );
      }
    }

    const mesRefs = await query<RowDataPacket[]>(
      "SELECT COUNT(*) AS c FROM daily_operation_record WHERE user_id = ?",
      [userId]
    );
    if (Number(mesRefs[0]?.c ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot delete: this account is still referenced by daily operation records. Deactivate it instead.",
        },
        { status: 409 }
      );
    }

    await suppressLogsCenter(() =>
      withTransaction(async (conn) => {
        await conn.execute(
          `UPDATE sparepart_mat_docs
           SET created_by_system_user_id = NULL
           WHERE created_by_system_user_id = ?`,
          [id]
        );
        await conn.execute("DELETE FROM system_users WHERE id = ?", [id]);
        await conn.execute("DELETE FROM users WHERE id = ?", [userId]);
      })
    );

    await recordLogsCenter({
      module: "settings",
      action: "delete",
      objectType: "account",
      objectRef: employeeNo ?? String(id),
      changes: [
        {
          field: "name",
          to: (current[0].name_en as string | null) ?? null,
          toCn: (current[0].name_cn as string | null) ?? null,
        },
      ],
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const errno = (error as { errno?: number }).errno;
    if (errno === 1451) {
      return NextResponse.json(
        {
          error:
            "Cannot delete: this account is still referenced by other records. Deactivate it instead.",
        },
        { status: 409 }
      );
    }
    console.error("DELETE /api/settings/accounts/[id] failed", error);
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
