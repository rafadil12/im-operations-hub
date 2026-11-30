import { describe, expect, it } from "vitest";

import { mapOrgChartToFlatNodes } from "./OrgChartView";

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
});
