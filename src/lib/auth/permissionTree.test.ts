import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/auth/access";
import {
  groupPermissions,
  PERMISSION_TREE,
  permissionAccessKind,
  type PermissionTreeDef,
} from "@/lib/auth/permissionTree";

function collectCodes(def: PermissionTreeDef): string[] {
  const own = def.codes ?? [];
  const nested = (def.children ?? []).flatMap(collectCodes);
  return [...own, ...nested];
}

function findNode(nodes: PermissionTreeDef[], id: string): PermissionTreeDef | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = findNode(node.children ?? [], id);
    if (nested) return nested;
  }
  return undefined;
}

describe("PERMISSION_TREE", () => {
  it("keeps top-level modules in the same order as the sidebar", () => {
    expect(PERMISSION_TREE.map((node) => node.id)).toEqual([
      "dashboard",
      "itsm",
      "daily-operation",
      "safety",
      "sparepart",
      "training",
      "report",
      "organization",
      "user-management",
      "logs-center",
    ]);
  });

  it("lists Organization pages like the sidebar, without employee management", () => {
    expect(findNode(PERMISSION_TREE, "organization")?.children?.map((c) => c.id)).toEqual([
      "organization-overview",
      "organization-shift",
      "organization-attendance",
      "organization-leave",
    ]);
    expect(findNode(PERMISSION_TREE, "organization-shift")?.children?.map((c) => c.id)).toEqual([
      "organization-shift-schedule",
      "organization-shift-calendar",
      "organization-shift-setup",
    ]);
  });

  it("puts account and position permissions under User Management pages", () => {
    expect(findNode(PERMISSION_TREE, "user-management")?.children?.map((c) => c.id)).toEqual([
      "user-management-accounts",
      "user-management-positions",
      "user-management-roles",
    ]);
    expect(findNode(PERMISSION_TREE, "user-management-accounts")?.codes).toEqual([
      PERMISSIONS.adminAccountsManage,
    ]);
    expect(findNode(PERMISSION_TREE, "user-management-positions")?.codes).toEqual([
      PERMISSIONS.organizationPositionManage,
    ]);
    expect(findNode(PERMISSION_TREE, "logs-center")?.codes).toEqual([PERMISSIONS.settingsAccess]);
  });

  it("classifies view, read, export, template, and access as read", () => {
    expect(permissionAccessKind(PERMISSIONS.overviewView)).toBe("read");
    expect(permissionAccessKind(PERMISSIONS.itsmRequestRead)).toBe("read");
    expect(permissionAccessKind(PERMISSIONS.itsmRequestExport)).toBe("read");
    expect(permissionAccessKind(PERMISSIONS.itsmRequestTemplate)).toBe("read");
    expect(permissionAccessKind(PERMISSIONS.settingsAccess)).toBe("read");
    expect(permissionAccessKind(PERMISSIONS.itsmRequestImport)).toBe("write");
    expect(permissionAccessKind(PERMISSIONS.sparepartDocumentPost)).toBe("write");
    expect(permissionAccessKind(PERMISSIONS.adminRolesManage)).toBe("write");
  });

  it("covers every catalog permission so none fall under Other", () => {
    const claimed = new Set(PERMISSION_TREE.flatMap(collectCodes));
    const catalog = Object.values(PERMISSIONS);
    expect([...claimed].sort()).toEqual([...catalog].sort());

    const rows = catalog.map((code, i) => ({
      id: i + 1,
      code,
      description: code,
    }));
    const tree = groupPermissions(rows);
    expect(tree.some((n) => n.id === "other")).toBe(false);
  });

  it("nests sparepart pages under Sparepart Management like the sidebar", () => {
    const overview = findNode(PERMISSION_TREE, "sparepart-overview");
    expect(overview?.codes).toEqual([PERMISSIONS.sparepartOverviewView]);

    const management = findNode(PERMISSION_TREE, "sparepart-management");
    expect(management?.label).toEqual({
      source: "nav",
      key: "sparepartManagement",
    });
    expect(management?.children?.map((c) => c.id)).toEqual([
      "sparepart-stock",
      "sparepart-material-movement",
      "sparepart-materials",
      "sparepart-locations",
    ]);

    const movement = findNode(PERMISSION_TREE, "sparepart-material-movement");
    expect(movement?.label).toEqual({
      source: "nav",
      key: "sparepartMaterialMovement",
    });
    expect(movement?.children?.map((c) => c.id)).toEqual([
      "sparepart-documents",
      "sparepart-history",
      "sparepart-post",
    ]);
    expect(findNode(PERMISSION_TREE, "sparepart-documents")?.codes).toEqual([
      PERMISSIONS.sparepartDocumentRead,
      PERMISSIONS.sparepartDocumentReverse,
    ]);
    expect(findNode(PERMISSION_TREE, "sparepart-history")?.codes).toEqual([
      PERMISSIONS.sparepartHistoryRead,
      PERMISSIONS.sparepartHistoryExport,
    ]);
    expect(findNode(PERMISSION_TREE, "sparepart-post")?.codes).toEqual([
      PERMISSIONS.sparepartDocumentPost,
    ]);
  });

  it("places safety overview and management under Safety", () => {
    const safety = findNode(PERMISSION_TREE, "safety");
    expect(safety?.children?.map((c) => c.id)).toEqual(["safety-overview", "safety-management"]);
    expect(findNode(PERMISSION_TREE, "safety-overview")?.codes).toEqual([
      PERMISSIONS.safetyOverviewView,
    ]);
    expect(findNode(PERMISSION_TREE, "safety-management")?.codes).toEqual([
      PERMISSIONS.safetySubmissionRead,
      PERMISSIONS.safetySubmissionCreate,
      PERMISSIONS.safetySubmissionUpdate,
      PERMISSIONS.safetySubmissionDelete,
    ]);
  });

  it("places training overview and activities under Training", () => {
    const training = findNode(PERMISSION_TREE, "training");
    expect(training?.children?.map((c) => c.id)).toEqual([
      "training-overview",
      "training-activities",
    ]);
    expect(findNode(PERMISSION_TREE, "training-overview")?.codes).toEqual([
      PERMISSIONS.trainingOverviewView,
    ]);
    expect(findNode(PERMISSION_TREE, "training-activities")?.codes).toEqual([
      PERMISSIONS.trainingSessionRead,
      PERMISSIONS.trainingSessionCreate,
      PERMISSIONS.trainingSessionUpdate,
      PERMISSIONS.trainingSessionDelete,
    ]);
  });

  it("places report overview, management, and projects under Report", () => {
    const report = findNode(PERMISSION_TREE, "report");
    expect(report?.children?.map((c) => c.id)).toEqual([
      "report-overview",
      "report-management",
      "report-projects",
    ]);
    expect(findNode(PERMISSION_TREE, "report-projects")?.codes).toEqual([
      PERMISSIONS.reportProjectRead,
      PERMISSIONS.reportProjectCreate,
      PERMISSIONS.reportProjectUpdate,
      PERMISSIONS.reportProjectDelete,
    ]);
  });

  it("uses Daily Operation sidebar labels", () => {
    expect(findNode(PERMISSION_TREE, "daily-management")?.label).toEqual({
      source: "nav",
      key: "management",
    });
    expect(findNode(PERMISSION_TREE, "daily-analysis")?.label).toEqual({
      source: "nav",
      key: "analysis",
    });
  });
});
