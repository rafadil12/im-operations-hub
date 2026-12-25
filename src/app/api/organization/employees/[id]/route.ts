import { NextRequest, NextResponse } from "next/server";

import {
  PERMISSIONS,
  requirePermission,
} from "@/lib/auth";

import {
  query,
  withTransaction,
} from "@/lib/db";
import {
  employeeCreateEvent,
  employeeDeleteEvent,
  employeeUpdateEvent,
  recordOrganization,
  type EmployeeFields,
} from "@/lib/logs-center/organizationRemark";
import { applyStaffReplacement, readStaffSeat, resolveAndValidateManagerId } from "@/lib/organization/approvalChain";
import { isDateOnly, isStatusReason, type StatusReason } from "@/lib/organization/employmentEnd";
import { purgeAfterAttendanceEnd } from "@/lib/organization/employmentEndService";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type EmployeeRow = {
  id: number;
  employee_no: string;
};

type ManagerRow = {
  id: number;
  name_en: string | null;
  employee_no: string;
};

function parseFlag(value: unknown, fallback = true): number {
  if (value === undefined || value === null || value === "") {
    return fallback ? 1 : 0;
  }
  if (value === true || value === 1 || value === "1") return 1;
  if (value === false || value === 0 || value === "0") return 0;
  return fallback ? 1 : 0;
}

function parseOptionalInt(
  value: unknown,
): number | null {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  const numberValue = Number(value);

  return Number.isInteger(numberValue)
    ? numberValue
    : null;
}

function parseDate(
  value: unknown,
): string | null {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  const valueString =
    String(value).trim();

  return valueString || null;
}

/* =========================================================
   GET
   /api/organization/employees/[id]
========================================================= */

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  const gate = await requirePermission(
    PERMISSIONS.organizationEmployeeRead,
  );

  if (gate instanceof NextResponse) {
    return gate;
  }

  try {
    const { id } =
      await context.params;

    const userId = Number(id);

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Valid employee ID is required.",
        },
        {
          status: 400,
        },
      );
    }

    const rows =
      await query<EmployeeRow[]>(
        `
        SELECT
          u.id,
          u.employee_no
        FROM users u
        WHERE u.id = ?
        LIMIT 1
        `,
        [userId],
      );

    if (!rows.length) {
      return NextResponse.json(
        {
          error:
            "Employee not found.",
        },
        {
          status: 404,
        },
      );
    }

    return NextResponse.json({
      data: rows[0],
    });
  } catch (error) {
    console.error(
      "GET /api/organization/employees/[id] failed",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Failed to load employee.",
      },
      {
        status: 500,
      },
    );
  }
}

/* =========================================================
   PUT
   /api/organization/employees/[id]

   UPDATE employee organization data.
========================================================= */

type EmployeeRemarkRow = {
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  division_en: string | null;
  division_cn: string | null;
  position_en: string | null;
  position_cn: string | null;
  employment_type: string | null;
  employment_status: string | null;
  join_date: string | null;
  work_location: string | null;
  team_name: string | null;
  manager_no: string | null;
  manager_en: string | null;
  manager_cn: string | null;
};

async function readEmployeeRemark(userId: number) {
  const rows = await query<EmployeeRemarkRow[]>(
    `
    SELECT
      u.employee_no,
      u.name_en,
      u.name_cn,
      d.name_en AS division_en,
      d.name_cn AS division_cn,
      p.name_en AS position_en,
      p.name_cn AS position_cn,
      eo.employment_type,
      eo.employment_status,
      eo.join_date,
      eo.work_location,
      eo.team_name,
      manager.employee_no AS manager_no,
      manager.name_en AS manager_en,
      manager.name_cn AS manager_cn
    FROM users u
    LEFT JOIN employee_organization eo
      ON eo.user_id = u.id
    LEFT JOIN divisions d
      ON d.id = u.division_id
    LEFT JOIN positions p
      ON p.id = eo.position_id
    LEFT JOIN users manager
      ON manager.id = eo.manager_id
    WHERE u.id = ?
    LIMIT 1
    `,
    [userId],
  );

  return rows[0] ?? null;
}

function remarkFields(row: EmployeeRemarkRow | null): EmployeeFields {
  return {
    positionEn: row?.position_en ?? "",
    positionCn: row?.position_cn ?? "",
    divisionEn: row?.division_en ?? "",
    divisionCn: row?.division_cn ?? "",
    status: row?.employment_status ?? "",
    employmentType: row?.employment_type ?? "",
    joinDate: row?.join_date ?? "",
    location: row?.work_location ?? "",
    team: row?.team_name ?? "",
    managerNo: row?.manager_no ?? "",
    managerEn: row?.manager_en ?? "",
    managerCn: row?.manager_cn ?? "",
  };
}

export async function PUT(
  request: NextRequest,
  context: RouteContext,
) {
  const gate = await requirePermission(
    PERMISSIONS.organizationEmployeeUpdate,
  );

  if (gate instanceof NextResponse) {
    return gate;
  }

  try {
    const { id } =
      await context.params;

    const routeUserId =
      Number(id);

    if (
      !Number.isInteger(
        routeUserId,
      ) ||
      routeUserId <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Valid employee ID is required.",
        },
        {
          status: 400,
        },
      );
    }

    const body =
      await request.json();

    const userId =
      routeUserId;

    const previousSeat = await readStaffSeat(userId);

    /*
     * -------------------------------------------------------
     * INPUT
     * -------------------------------------------------------
     */

    const positionId =
      parseOptionalInt(
        body.position_id,
      );

    const requestedManagerId =
      body.manager_id === undefined
        ? undefined
        : parseOptionalInt(body.manager_id);

    let managerId: number | null;
    try {
      managerId = await resolveAndValidateManagerId({
        userId,
        positionId,
        requestedManagerId,
      });
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Invalid manager assignment.",
        },
        { status: 400 },
      );
    }

    const employmentType =
      body.employment_type ||
      "Permanent";

    const employmentStatus =
      body.employment_status ||
      "Active";

    const joinDate =
      parseDate(
        body.join_date,
      );

    const workLocation =
      body.work_location
        ?.toString()
        .trim() || null;

    const teamName =
      body.team_name
        ?.toString()
        .trim() || null;

    const includeInSchedule = parseFlag(body.include_in_schedule, true);
    const includeInAttendance = parseFlag(body.include_in_attendance, true);
    const showInOrgChart = parseFlag(body.show_in_org_chart, true);
    const showInDirectory = parseFlag(body.show_in_directory, true);

    // Counted = Active and included in attendance. Otherwise the last counted
    // date + a fixed reason may be given; rows after that date are removed.
    const countedInAttendance = employmentStatus === "Active" && includeInAttendance === 1;
    const rawEndDate = parseDate(body.attendance_end_date);
    if (!countedInAttendance && rawEndDate !== null && !isDateOnly(rawEndDate)) {
      return NextResponse.json(
        { error: "attendance_end_date must be YYYY-MM-DD." },
        { status: 400 },
      );
    }
    if (!countedInAttendance && rawEndDate !== null && !isStatusReason(body.status_reason)) {
      return NextResponse.json(
        { error: "A reason (status_reason) is required with the last working date." },
        { status: 400 },
      );
    }
    const attendanceEndDate = countedInAttendance ? null : rawEndDate;
    const statusReason: StatusReason | null =
      attendanceEndDate && isStatusReason(body.status_reason) ? body.status_reason : null;

    /*
     * -------------------------------------------------------
     * VALIDATE USER
     * -------------------------------------------------------
     */

    const users =
      await query<EmployeeRow[]>(
        `
        SELECT
          id,
          employee_no
        FROM users
        WHERE id = ?
        LIMIT 1
        `,
        [userId],
      );

    if (!users.length) {
      return NextResponse.json(
        {
          error:
            "Employee not found.",
        },
        {
          status: 404,
        },
      );
    }

    /*
     * SUPERADMIN tidak boleh menjadi
     * employee organization.
     */

    if (
      users[0].employee_no ===
      "SUPERADMIN"
    ) {
      return NextResponse.json(
        {
          error:
            "SUPERADMIN is not an employee.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * SELF MANAGER CHECK
     */

    if (
      managerId === userId
    ) {
      return NextResponse.json(
        {
          error:
            "Employee cannot be their own manager.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * -------------------------------------------------------
     * VALIDATE MANAGER
     * -------------------------------------------------------
     */

    if (
      managerId !== null
    ) {
      const managers =
        await query<ManagerRow[]>(
          `
          SELECT
            id,
            name_en,
            employee_no
          FROM users
          WHERE id = ?
          LIMIT 1
          `,
          [managerId],
        );

      if (!managers.length) {
        return NextResponse.json(
          {
            error:
              "Automatic manager was not found.",
          },
          {
            status: 400,
          },
        );
      }

      if (
        managers[0].employee_no ===
        "SUPERADMIN"
      ) {
        return NextResponse.json(
          {
            error:
              "SUPERADMIN cannot be an organization manager.",
          },
          {
            status: 400,
          },
        );
      }
    }

    /*
     * -------------------------------------------------------
     * CHECK ORGANIZATION RECORD
     * -------------------------------------------------------
     */

    const beforeRow = await readEmployeeRemark(userId);

    let nextPositionEn = "";
    let nextPositionCn = "";
    if (positionId) {
      const positionRows = await query<
        { name_en: string | null; name_cn: string | null }[]
      >(
        `
        SELECT name_en, name_cn
        FROM positions
        WHERE id = ?
        LIMIT 1
        `,
        [positionId],
      );
      nextPositionEn = positionRows[0]?.name_en ?? "";
      nextPositionCn = positionRows[0]?.name_cn ?? "";
    }

    let nextManagerNo = "";
    let nextManagerEn = "";
    let nextManagerCn = "";
    if (managerId !== null) {
      const managerRows = await query<
        {
          employee_no: string;
          name_en: string | null;
          name_cn: string | null;
        }[]
      >(
        `
        SELECT employee_no, name_en, name_cn
        FROM users
        WHERE id = ?
        LIMIT 1
        `,
        [managerId],
      );
      nextManagerNo = managerRows[0]?.employee_no ?? "";
      nextManagerEn = managerRows[0]?.name_en ?? "";
      nextManagerCn = managerRows[0]?.name_cn ?? "";
    }

    const remarkIdentity = {
      employeeNo: beforeRow?.employee_no ?? users[0].employee_no,
      nameEn: beforeRow?.name_en ?? "",
      nameCn: beforeRow?.name_cn ?? "",
    };
    const beforeFields = remarkFields(beforeRow);
    const afterFields: EmployeeFields = {
      ...beforeFields,
      positionEn: nextPositionEn,
      positionCn: nextPositionCn,
      status: String(employmentStatus),
      employmentType: String(employmentType),
      joinDate: joinDate ?? "",
      location: workLocation ?? "",
      team: teamName ?? "",
      managerNo: nextManagerNo,
      managerEn: nextManagerEn,
      managerCn: nextManagerCn,
    };

    const existing =
      await query<
        {
          id: number;
          employment_status: string | null;
          include_in_attendance: number | null;
          attendance_end_date: string | null;
        }[]
      >(
        `
        SELECT
          id,
          employment_status,
          include_in_attendance,
          attendance_end_date
        FROM employee_organization
        WHERE user_id = ?
        LIMIT 1
        `,
        [userId],
      );

    /*
     * -------------------------------------------------------
     * UPDATE EXISTING
     * -------------------------------------------------------
     */

    if (existing.length) {
      const wasCounted =
        existing[0].employment_status === "Active" &&
        Number(existing[0].include_in_attendance ?? 1) === 1;
      if (wasCounted && !countedInAttendance && !attendanceEndDate) {
        return NextResponse.json(
          {
            error:
              "Last working date and reason are required when removing an employee from attendance.",
          },
          { status: 400 },
        );
      }
      // Already excluded and no new date sent: keep the stored end date/reason.
      const keepStoredEnd = !countedInAttendance && !attendanceEndDate;

      await withTransaction(
        async (conn) => {
          await conn.execute(
            `
            UPDATE employee_organization

            SET
              position_id = ?,
              manager_id = ?,
              employment_type = ?,
              employment_status = ?,
              join_date = ?,
              work_location = ?,
              team_name = ?,
              include_in_schedule = ?,
              include_in_attendance = ?,
              show_in_org_chart = ?,
              show_in_directory = ?,
              attendance_end_date = IF(?, attendance_end_date, ?),
              status_reason = IF(?, status_reason, ?)

            WHERE user_id = ?
            `,
            [
              positionId,
              managerId,
              employmentType,
              employmentStatus,
              joinDate,
              workLocation,
              teamName,
              includeInSchedule,
              includeInAttendance,
              showInOrgChart,
              showInDirectory,
              keepStoredEnd ? 1 : 0,
              attendanceEndDate,
              keepStoredEnd ? 1 : 0,
              statusReason,
              userId,
            ],
          );
        },
      );

      if (attendanceEndDate) {
        await purgeAfterAttendanceEnd(userId, attendanceEndDate);
      }

      await recordOrganization(
        employeeUpdateEvent(remarkIdentity, beforeFields, afterFields),
      );

      await applyStaffReplacement(userId, previousSeat);

      return NextResponse.json({
        ok: true,
        action: "updated",
        user_id: userId,
        manager_id: managerId,
      });
    }

    /*
     * -------------------------------------------------------
     * CREATE IF NOT EXISTS
     * -------------------------------------------------------
     */

    const result =
      await withTransaction(
        async (conn) => {
          const [
            insertResult,
          ] = await conn.execute(
            `
            INSERT INTO employee_organization (
              user_id,
              position_id,
              manager_id,
              employment_type,
              employment_status,
              join_date,
              work_location,
              team_name,
              include_in_schedule,
              include_in_attendance,
              show_in_org_chart,
              show_in_directory
            )

            VALUES (
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?
            )
            `,
            [
              userId,
              positionId,
              managerId,
              employmentType,
              employmentStatus,
              joinDate,
              workLocation,
              teamName,
              includeInSchedule,
              includeInAttendance,
              showInOrgChart,
              showInDirectory,
            ],
          );

          return insertResult;
        },
      );

    await recordOrganization(
      employeeCreateEvent(remarkIdentity, afterFields),
    );

    await applyStaffReplacement(userId, previousSeat);

    return NextResponse.json(
      {
        ok: true,
        action: "created",
        user_id: userId,
        manager_id: managerId,
        id:
          "insertId" in result
            ? result.insertId
            : null,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    console.error(
      "PUT /api/organization/employees/[id] failed",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to update employee organization data.",
      },
      {
        status: 500,
      },
    );
  }
}

/* =========================================================
   PATCH
   /api/organization/employees/[id]

   Deactivate / change status.
========================================================= */

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
) {
  const gate = await requirePermission(
    PERMISSIONS.organizationEmployeeUpdate,
  );

  if (gate instanceof NextResponse) {
    return gate;
  }

  try {
    const { id } =
      await context.params;

    const userId = Number(id);

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Valid employee ID is required.",
        },
        {
          status: 400,
        },
      );
    }

    const body =
      await request.json();

    const employmentStatus =
      body.employment_status
        ?.toString()
        .trim();

    if (
      !employmentStatus
    ) {
      return NextResponse.json(
        {
          error:
            "employment_status is required.",
        },
        {
          status: 400,
        },
      );
    }

    const allowedStatuses = [
      "Active",
      "On Leave",
      "Inactive",
      "Resigned",
      "Terminated",
    ];

    if (
      !allowedStatuses.includes(
        employmentStatus,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid employment status.",
        },
        {
          status: 400,
        },
      );
    }

    const existing =
      await query<
        {
          id: number;
        }[]
      >(
        `
        SELECT
          id
        FROM employee_organization
        WHERE user_id = ?
        LIMIT 1
        `,
        [userId],
      );

    if (!existing.length) {
      return NextResponse.json(
        {
          error:
            "Employee organization data not found.",
        },
        {
          status: 404,
        },
      );
    }

    const beforeRow = await readEmployeeRemark(userId);
    const beforeFields = remarkFields(beforeRow);
    const afterFields: EmployeeFields = {
      ...beforeFields,
      status: employmentStatus,
    };
    const previousSeat = await readStaffSeat(userId);

    await withTransaction(
      async (conn) => {
        await conn.execute(
          `
          UPDATE employee_organization

          SET
            employment_status = ?

          WHERE user_id = ?
          `,
          [
            employmentStatus,
            userId,
          ],
        );
      },
    );

    await recordOrganization(
      employeeUpdateEvent(
        {
          employeeNo: beforeRow?.employee_no ?? "",
          nameEn: beforeRow?.name_en ?? "",
          nameCn: beforeRow?.name_cn ?? "",
        },
        beforeFields,
        afterFields,
      ),
    );

    await applyStaffReplacement(userId, previousSeat);

    return NextResponse.json({
      ok: true,
      user_id: userId,
      employment_status:
        employmentStatus,
    });
  } catch (error) {
    console.error(
      "PATCH /api/organization/employees/[id] failed",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Failed to update employee status.",
      },
      {
        status: 500,
      },
    );
  }
}

/* =========================================================
   DELETE
   /api/organization/employees/[id]
========================================================= */

export async function DELETE(
  _request: NextRequest,
  context: RouteContext,
) {
  const gate = await requirePermission(
    PERMISSIONS.organizationEmployeeDelete,
  );

  if (gate instanceof NextResponse) {
    return gate;
  }

  try {
    const { id } =
      await context.params;

    const userId = Number(id);

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Valid employee ID is required.",
        },
        {
          status: 400,
        },
      );
    }

    const existing =
      await query<
        {
          id: number;
          employment_status: string | null;
        }[]
      >(
        `
        SELECT
          id,
          employment_status
        FROM employee_organization
        WHERE user_id = ?
        LIMIT 1
        `,
        [userId],
      );

    if (!existing.length) {
      return NextResponse.json(
        {
          error:
            "Employee organization data not found.",
        },
        {
          status: 404,
        },
      );
    }

    if (existing[0].employment_status === "Active") {
      return NextResponse.json(
        {
          error:
            "Active employees cannot be deleted. Change the status to Inactive first.",
        },
        {
          status: 409,
        },
      );
    }

    const beforeRow = await readEmployeeRemark(userId);

    await withTransaction(
      async (conn) => {
        await conn.execute(
          `
          DELETE FROM employee_organization
          WHERE user_id = ?
          `,
          [userId],
        );
      },
    );

    await recordOrganization(
      employeeDeleteEvent(
        {
          employeeNo: beforeRow?.employee_no ?? "",
          nameEn: beforeRow?.name_en ?? "",
          nameCn: beforeRow?.name_cn ?? "",
        },
        remarkFields(beforeRow),
      ),
    );

    return NextResponse.json({
      ok: true,
      user_id: userId,
      deleted: true,
    });
  } catch (error) {
    console.error(
      "DELETE /api/organization/employees/[id] failed",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Failed to delete employee organization data.",
      },
      {
        status: 500,
      },
    );
  }
}