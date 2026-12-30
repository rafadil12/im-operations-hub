import { describe, expect, it } from "vitest";

import { computeOrganizationOverviewMetrics } from "./overviewMetrics";

describe("computeOrganizationOverviewMetrics", () => {
  it("uses monthly present / absent / AL+MC+UPL totals and hides GM from directory", () => {
    const metrics = computeOrganizationOverviewMetrics({
      employees: [
        {
          user_id: 1,
          employee_no: "620000125",
          name_en: "Wang Chunlai",
          name_cn: "王春来",
          division_name_en: null,
          position_id: 1,
          position_name_en: "General Manager",
          position_level: 1,
          employment_status: "Active",
          show_in_directory: 0,
          show_in_org_chart: 1,
          include_in_attendance: 0,
          manager_id: null,
        },
        {
          user_id: 2,
          employee_no: "E001",
          name_en: "Ari Wira Saputra",
          name_cn: null,
          division_name_en: "MES",
          position_id: 2,
          position_name_en: "MES Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: null,
        },
        {
          user_id: 3,
          employee_no: "E002",
          name_en: "Antoni Lau",
          name_cn: null,
          division_name_en: "IT",
          position_id: 3,
          position_name_en: "IT Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: null,
        },
        {
          user_id: 4,
          employee_no: "E003",
          name_en: "Galuh",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: 4,
          position_name_en: "Intelligent Logistics Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: null,
        },
      ],
      attendanceRows: [
        { employee_no: "E001", attendance_date: "2026-08-01", attendance_value: "8" },
        { employee_no: "E001", attendance_date: "2026-08-02", attendance_value: "AL" },
        { employee_no: "E002", attendance_date: "2026-08-01", attendance_value: "A" },
        { employee_no: "E002", attendance_date: "2026-08-02", attendance_value: "MC" },
        { employee_no: "E003", attendance_date: "2026-08-01", attendance_value: "UPL" },
        { employee_no: "E003", attendance_date: "2026-08-02", attendance_value: "10.5" },
      ],
      referenceDate: new Date("2026-08-15"),
    });

    expect(metrics.totalPersonel).toBe(3);
    expect(metrics.presentCount).toBe(2);
    expect(metrics.absentCount).toBe(1);
    expect(metrics.onLeaveCount).toBe(3);
    expect(metrics.attendanceRate).toBe(33.3);
    expect(metrics.orgChart.nodes.some((node) => node.nameEn === "Wang Chunlai")).toBe(true);
    expect(metrics.orgChart.nodes.filter((node) => node.kind === "person")).toHaveLength(4);
    expect(metrics.departmentPerformance).toHaveLength(3);
    expect(metrics.departmentPerformance[2]?.employees).toBe(1);
  });

  it("excludes on-leave and unassigned-position staff from chart and directory", () => {
    const metrics = computeOrganizationOverviewMetrics({
      employees: [
        {
          user_id: 10,
          employee_no: "IL01",
          name_en: "Active Staff",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: 10,
          position_name_en: "Intelligent Logistics Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: null,
        },
        {
          user_id: 11,
          employee_no: "IL02",
          name_en: "On Leave Staff",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: 11,
          position_name_en: "Intelligent Logistics Staff",
          position_level: 3,
          employment_status: "On Leave",
          manager_id: null,
        },
        {
          user_id: 12,
          employee_no: "IL03",
          name_en: "No Position",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: null,
          position_name_en: null,
          employment_status: "Active",
          manager_id: null,
        },
      ],
      attendanceRows: [],
    });

    const people = metrics.orgChart.nodes.filter((node) => node.kind === "person");
    expect(people.map((p) => p.nameEn)).toEqual(["Active Staff"]);
    expect(metrics.departmentPerformance[0]?.employees).toBe(1);
  });

  it("builds hierarchy from manager_id and marks the highest rank in a division as Lead", () => {
    const metrics = computeOrganizationOverviewMetrics({
      employees: [
        {
          user_id: 1,
          employee_no: "GM01",
          name_en: "Wang Chunlai",
          name_cn: "王春来",
          division_name_en: null,
          position_id: 1,
          position_name_en: "General Manager",
          position_level: 1,
          employment_status: "Active",
          show_in_directory: 0,
          manager_id: null,
        },
        {
          user_id: 2,
          employee_no: "SUP01",
          name_en: "Antoni Lau",
          name_cn: "刘安东",
          division_name_en: null,
          position_id: 2,
          position_name_en: "Supervisor",
          position_level: 2,
          employment_status: "Active",
          manager_id: 1,
        },
        {
          user_id: 3,
          employee_no: "IT01",
          name_en: "Jonatan",
          name_cn: null,
          division_name_en: "IT",
          position_id: 3,
          position_name_en: "IT Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: 2,
        },
        {
          user_id: 4,
          employee_no: "IT02",
          name_en: "Iqbal Nugroho",
          name_cn: null,
          division_name_en: "IT",
          position_id: 4,
          position_name_en: "IT Technician",
          position_level: 4,
          employment_status: "Active",
          manager_id: 3,
        },
        {
          user_id: 5,
          employee_no: "MES01",
          name_en: "Ari Wira Saputra",
          name_cn: null,
          division_name_en: "MES",
          position_id: 5,
          position_name_en: "MES Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: 2,
        },
      ],
      attendanceRows: [],
    });

    const byName = Object.fromEntries(
      metrics.orgChart.nodes.map((node) => [node.nameEn, node]),
    );

    expect(byName["Antoni Lau"]?.parentId).toBe("person:1");
    expect(byName["Jonatan"]?.parentId?.startsWith("division:")).toBe(true);
    expect(byName["Iqbal Nugroho"]?.parentId).toBe("person:3");
    expect(byName["Jonatan"]?.isLead).toBe(true);
    expect(byName["Iqbal Nugroho"]?.isLead).toBe(false);
    expect(byName["Ari Wira Saputra"]?.isLead).toBe(true);
    expect(metrics.totalPersonel).toBe(4);
  });

  it("moves the IT lead when the staff position is reassigned", () => {
    const base = [
      {
        user_id: 2,
        employee_no: "SUP01",
        name_en: "Antoni Lau",
        name_cn: null,
        division_name_en: null,
        position_id: 2,
        position_name_en: "Supervisor",
        position_level: 2,
        employment_status: "Active" as const,
        manager_id: null,
      },
      {
        user_id: 3,
        employee_no: "IT01",
        name_en: "Jonatan",
        name_cn: null,
        division_name_en: "IT",
        position_id: 3,
        position_name_en: "IT Staff",
        position_level: 3,
        employment_status: "Active" as const,
        manager_id: 2,
      },
      {
        user_id: 4,
        employee_no: "IT02",
        name_en: "Vincent",
        name_cn: null,
        division_name_en: "IT",
        position_id: 4,
        position_name_en: "IT Technician",
        position_level: 4,
        employment_status: "Active" as const,
        manager_id: 3,
      },
    ];

    const before = computeOrganizationOverviewMetrics({
      employees: base,
      attendanceRows: [],
    });
    expect(
      before.orgChart.nodes.find((node) => node.nameEn === "Jonatan")?.isLead,
    ).toBe(true);

    const after = computeOrganizationOverviewMetrics({
      employees: base.map((row) => {
        if (row.employee_no === "IT01") {
          return {
            ...row,
            position_name_en: "IT Technician",
            position_level: 4,
            manager_id: 4,
          };
        }
        if (row.employee_no === "IT02") {
          return {
            ...row,
            position_name_en: "IT Staff",
            position_level: 3,
            manager_id: 2,
          };
        }
        return row;
      }),
      attendanceRows: [],
    });

    expect(
      after.orgChart.nodes.find((node) => node.nameEn === "Vincent")?.isLead,
    ).toBe(true);
    expect(
      after.orgChart.nodes.find((node) => node.nameEn === "Jonatan")?.isLead,
    ).toBe(false);
    expect(
      after.orgChart.nodes.find((node) => node.nameEn === "Jonatan")?.parentId,
    ).toBe("person:4");
  });

  it("hangs a division with no staff under the supervisor", () => {
    const metrics = computeOrganizationOverviewMetrics({
      employees: [
        {
          user_id: 2,
          employee_no: "SUP01",
          name_en: "Antoni Lau",
          name_cn: null,
          division_name_en: null,
          position_id: 2,
          position_name_en: "Supervisor",
          position_level: 2,
          employment_status: "Active",
          manager_id: null,
        },
        {
          user_id: 9,
          employee_no: "IL01",
          name_en: "Aulia",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: 12,
          position_name_en: "Intelligent Logistics Technician",
          position_level: 4,
          employment_status: "Active",
          manager_id: 3,
        },
        {
          user_id: 10,
          employee_no: "IL02",
          name_en: "Azwar",
          name_cn: null,
          division_name_en: "Intelligent Logistics",
          position_id: 12,
          position_name_en: "Intelligent Logistics Technician",
          position_level: 4,
          employment_status: "Active",
          manager_id: 3,
        },
      ],
      attendanceRows: [],
    });

    const division = metrics.orgChart.nodes.find(
      (node) => node.kind === "division" && node.nameEn === "Intelligent Logistics",
    );
    const aulia = metrics.orgChart.nodes.find((node) => node.nameEn === "Aulia");
    const azwar = metrics.orgChart.nodes.find((node) => node.nameEn === "Azwar");
    expect(division?.parentId).toBe("person:2");
    expect(aulia?.parentId).toBe(division?.id);
    expect(azwar?.parentId).toBe(division?.id);
    expect(aulia?.isLead).toBe(false);
    expect(azwar?.isLead).toBe(false);
  });

  it("scores department performance over recorded work/leave/absent days only", () => {
    const metrics = computeOrganizationOverviewMetrics({
      employees: [
        {
          user_id: 2,
          employee_no: "E001",
          name_en: "Ari",
          name_cn: null,
          division_name_en: "MES",
          position_id: 2,
          position_name_en: "MES Staff",
          position_level: 3,
          employment_status: "Active",
          manager_id: null,
        },
      ],
      attendanceRows: [
        { employee_no: "E001", attendance_date: "2026-12-19", attendance_value: "8" },
        { employee_no: "E001", attendance_date: "2026-12-20", attendance_value: "OFF" },
        { employee_no: "E001", attendance_date: "2026-12-21", attendance_value: "8" },
        { employee_no: "E001", attendance_date: "2026-12-22", attendance_value: "AL" },
        { employee_no: "E001", attendance_date: "2026-12-23", attendance_value: "8" },
        // Dec 24–25 not yet recorded (future days in period)
      ],
      startDate: "2026-12-19",
      endDate: "2026-12-25",
    });

    // 3 present out of 4 scored days (3 present + 1 AL; OFF and future days excluded) = 75%
    expect(metrics.attendanceRate).toBe(75);
    expect(metrics.departmentPerformance).toHaveLength(1);
    expect(metrics.departmentPerformance[0]?.present).toBe(3);
    expect(metrics.departmentPerformance[0]?.leave).toBe(1);
    expect(metrics.departmentPerformance[0]?.attendanceRate).toBe(75);
  });
});
