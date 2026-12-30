import { describe, expect, it } from "vitest";

import {
  buildOrgTree,
  hasSyntheticCompanyRoot,
  mapOrgChartToFlatNodes,
} from "./OrgChartView";

const labels = {
  departmentManager: "Department Manager",
  supervisor: "Supervisor",
  lead: "Lead",
  personel: "Personel",
};

describe("mapOrgChartToFlatNodes", () => {
  it("maps generic hierarchy nodes for d3-org-chart", () => {
    const rows = mapOrgChartToFlatNodes(
      {
        company: "Intelligent Manufacturing Department",
        nodes: [
          {
            id: "person:1",
            parentId: null,
            nameEn: "Wang Chunlai",
            nameCn: "王春来",
            roleEn: "General Manager",
            roleCn: "总经理",
            kind: "person",
          },
          {
            id: "person:2",
            parentId: "person:1",
            nameEn: "Antoni Lau",
            nameCn: "刘安东",
            roleEn: "Supervisor",
            roleCn: "导师",
            kind: "person",
          },
          {
            id: "division:2:IT",
            parentId: "person:2",
            nameEn: "IT",
            nameCn: "IT",
            roleEn: "2",
            roleCn: "2",
            kind: "division",
            division: "IT",
          },
          {
            id: "person:3",
            parentId: "division:2:IT",
            nameEn: "Jonatan",
            nameCn: "Jonatan",
            roleEn: "IT Staff · Lead",
            roleCn: "IT员工 · 负责人",
            kind: "person",
            division: "IT",
            isLead: true,
          },
          {
            id: "person:4",
            parentId: "person:3",
            nameEn: "Iqbal Nugroho",
            nameCn: "Iqbal Nugroho",
            roleEn: "IT Technician",
            roleCn: "IT技术员",
            kind: "person",
            division: "IT",
          },
        ],
      },
      labels,
      "en",
    );

    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get("person:2")).toMatchObject({
      parentId: "person:1",
      name: "Antoni Lau",
      role: "Supervisor",
    });
    expect(byId.get("division:2:IT")?.parentId).toBe("person:2");
    expect(byId.get("person:3")).toMatchObject({
      parentId: "division:2:IT",
      name: "Jonatan",
      role: "IT Staff · Lead",
    });
    expect(byId.get("person:4")).toMatchObject({
      parentId: "person:3",
      name: "Iqbal Nugroho",
      role: "IT Technician",
    });
  });

  it("uses Chinese names and roles", () => {
    const rows = mapOrgChartToFlatNodes(
      {
        company: "智能制造部",
        nodes: [
          {
            id: "person:2",
            parentId: null,
            nameEn: "Antoni Lau",
            nameCn: "刘安东",
            roleEn: "Supervisor",
            roleCn: "导师",
            kind: "person",
          },
        ],
      },
      labels,
      "cn",
    );

    expect(rows.find((row) => row.id === "person:2")).toMatchObject({
      name: "刘安东",
      role: "导师",
    });
  });

  it("detects when a synthetic company root is needed and marks lead/top-level metadata", () => {
    const multiRootChart = {
      company: "Intelligent Manufacturing Department",
      nodes: [
        {
          id: "person:1",
          parentId: null,
          nameEn: "Manager A",
          nameCn: "经理A",
          roleEn: "Manager",
          roleCn: "经理",
          kind: "person" as const,
        },
        {
          id: "person:2",
          parentId: null,
          nameEn: "Lead B",
          nameCn: "负责人B",
          roleEn: "IT Staff · Lead",
          roleCn: "IT员工 · 负责人",
          kind: "person" as const,
          division: "IT",
          isLead: true,
        },
      ],
    };

    expect(hasSyntheticCompanyRoot(multiRootChart)).toBe(true);
    const rows = mapOrgChartToFlatNodes(multiRootChart, labels, "en");
    expect(rows.find((r) => r.id === "company-root")?.name).toBe(
      "Intelligent Manufacturing Department"
    );
    expect(rows.find((r) => r.id === "person:1")).toMatchObject({
      isTopLevel: true,
      isLead: false,
    });
    expect(rows.find((r) => r.id === "person:2")).toMatchObject({
      isTopLevel: false,
      isLead: true,
      leadBadge: "Lead",
    });
  });

  it("builds a recursive tree that includes newly added members, sub-levels, and new divisions", () => {
    const rows = mapOrgChartToFlatNodes(
      {
        company: "Intelligent Manufacturing Department",
        nodes: [
          {
            id: "person:1",
            parentId: null,
            nameEn: "Wang Chunlai",
            nameCn: "王春来",
            roleEn: "General Manager",
            roleCn: "总经理",
            kind: "person",
          },
          {
            id: "division:1:IT",
            parentId: "person:1",
            nameEn: "IT",
            nameCn: "IT",
            roleEn: "3",
            roleCn: "3",
            kind: "division",
            division: "IT",
          },
          {
            id: "person:2",
            parentId: "division:1:IT",
            nameEn: "Vincent",
            nameCn: "Vincent",
            roleEn: "IT Staff · Lead",
            roleCn: "IT员工 · 负责人",
            kind: "person",
            division: "IT",
            isLead: true,
          },
          {
            id: "person:3",
            parentId: "person:2",
            nameEn: "Iqbal",
            nameCn: "Iqbal",
            roleEn: "IT Technician",
            roleCn: "IT技术员",
            kind: "person",
            division: "IT",
          },
          {
            id: "person:4",
            parentId: "person:3",
            nameEn: "New Hire",
            nameCn: "新员工",
            roleEn: "Junior IT",
            roleCn: "初级IT",
            kind: "person",
            division: "IT",
          },
          {
            id: "division:1:QA",
            parentId: "person:1",
            nameEn: "QA",
            nameCn: "质量",
            roleEn: "1",
            roleCn: "1",
            kind: "division",
            division: "QA",
          },
          {
            id: "person:5",
            parentId: "division:1:QA",
            nameEn: "QA Engineer",
            nameCn: "质量工程师",
            roleEn: "QA Staff",
            roleCn: "质量员工",
            kind: "person",
            division: "QA",
          },
        ],
      },
      labels,
      "en"
    );

    const tree = buildOrgTree(rows);
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe("Wang Chunlai");
    expect(tree[0].children.map((d) => d.name)).toEqual(["IT", "QA"]);
    // Nested 3-level branch under IT: Vincent -> Iqbal -> New Hire
    const itDivision = tree[0].children[0];
    expect(itDivision.children[0].name).toBe("Vincent");
    expect(itDivision.children[0].children[0].name).toBe("Iqbal");
    expect(itDivision.children[0].children[0].children[0].name).toBe("New Hire");
  });
});
