import { PERMISSIONS } from "./access";

export type PermissionRow = {
  id: number;
  code: string;
  description: string | null;
};

/** Label resolved via i18n in the picker. */
export type PermissionTreeLabel =
  | {
      source: "nav";
      key:
        | "dashboard"
        | "overview"
        | "itsm"
        | "dailyOperation"
        | "safety"
        | "training"
        | "report"
        | "reportWeeklyReport"
        | "reportSummary"
        | "reportReports"
        | "reportProjects"
        | "sparepart"
        | "settings"
        | "userManagement"
        | "management"
        | "analysis"
        | "master"
        | "moduleManagement"
        | "moduleAnalysis"
        | "settingsRoles"
        | "settingsAccounts"
        | "sparepartManagement"
        | "sparepartStock"
        | "sparepartMaterialMovement"
        | "sparepartPost"
        | "sparepartDocuments"
        | "sparepartMovementHistory"
        | "sparepartMaterials"
        | "sparepartLocations"
        | "organization"
        | "shift"
        | "attendance";
    }
  | { source: "settings"; key: "permissionsAccess" | "permissionsOther" };

export type PermissionTreeDef = {
  id: string;
  label: PermissionTreeLabel;
  /** Permission codes attached directly under this node. */
  codes?: string[];
  children?: PermissionTreeDef[];
};

/** Sidebar-aligned permission tree — top-level order matches `sidebarConfig.ts` navItems. */
export const PERMISSION_TREE: PermissionTreeDef[] = [
  {
    id: "dashboard",
    label: { source: "nav", key: "dashboard" },
    codes: [PERMISSIONS.overviewView],
  },
  {
    id: "itsm",
    label: { source: "nav", key: "itsm" },
    children: [
      {
        id: "itsm-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.itsmOverviewView],
      },
      {
        id: "itsm-management",
        label: { source: "nav", key: "moduleManagement" },
        codes: [
          PERMISSIONS.itsmRequestRead,
          PERMISSIONS.itsmRequestImport,
          PERMISSIONS.itsmRequestExport,
          PERMISSIONS.itsmRequestTemplate,
        ],
      },
      {
        id: "itsm-analysis",
        label: { source: "nav", key: "moduleAnalysis" },
        codes: [PERMISSIONS.itsmAnalysisView],
      },
    ],
  },
  {
    id: "daily-operation",
    label: { source: "nav", key: "dailyOperation" },
    children: [
      {
        id: "daily-management",
        label: { source: "nav", key: "management" },
        codes: [
          PERMISSIONS.dailyRecordRead,
          PERMISSIONS.dailyRecordCreate,
          PERMISSIONS.dailyRecordUpdate,
          PERMISSIONS.dailyRecordDelete,
          PERMISSIONS.dailyRecordImport,
          PERMISSIONS.dailyRecordExport,
          PERMISSIONS.dailyRecordTemplate,
        ],
      },
      {
        id: "daily-analysis",
        label: { source: "nav", key: "analysis" },
        codes: [PERMISSIONS.dailyAnalysisView],
      },
      {
        id: "daily-master",
        label: { source: "nav", key: "master" },
        codes: [PERMISSIONS.dailyMasterManage],
      },
    ],
  },
  {
    id: "safety",
    label: { source: "nav", key: "safety" },
    children: [
      {
        id: "safety-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.safetyOverviewView],
      },
      {
        id: "safety-management",
        label: { source: "nav", key: "moduleManagement" },
        codes: [
          PERMISSIONS.safetySubmissionRead,
          PERMISSIONS.safetySubmissionCreate,
          PERMISSIONS.safetySubmissionUpdate,
          PERMISSIONS.safetySubmissionDelete,
        ],
      },
    ],
  },
  {
    id: "sparepart",
    label: { source: "nav", key: "sparepart" },
    children: [
      {
        id: "sparepart-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.sparepartOverviewView],
      },
      {
        id: "sparepart-management",
        label: { source: "nav", key: "sparepartManagement" },
        children: [
          {
            id: "sparepart-stock",
            label: { source: "nav", key: "sparepartStock" },
            codes: [PERMISSIONS.sparepartStockView],
          },
          {
            id: "sparepart-material-movement",
            label: { source: "nav", key: "sparepartMaterialMovement" },
            children: [
              {
                id: "sparepart-documents",
                label: { source: "nav", key: "sparepartDocuments" },
                codes: [PERMISSIONS.sparepartDocumentRead, PERMISSIONS.sparepartDocumentReverse],
              },
              {
                id: "sparepart-history",
                label: { source: "nav", key: "sparepartMovementHistory" },
                codes: [PERMISSIONS.sparepartHistoryRead, PERMISSIONS.sparepartHistoryExport],
              },
              {
                id: "sparepart-post",
                label: { source: "nav", key: "sparepartPost" },
                codes: [PERMISSIONS.sparepartDocumentPost],
              },
            ],
          },
          {
            id: "sparepart-materials",
            label: { source: "nav", key: "sparepartMaterials" },
            codes: [
              PERMISSIONS.sparepartMaterialsRead,
              PERMISSIONS.sparepartMaterialsCreate,
              PERMISSIONS.sparepartMaterialsUpdate,
              PERMISSIONS.sparepartMaterialsDelete,
              PERMISSIONS.sparepartMaterialsImport,
              PERMISSIONS.sparepartMaterialsExport,
              PERMISSIONS.sparepartMaterialsTemplate,
            ],
          },
          {
            id: "sparepart-locations",
            label: { source: "nav", key: "sparepartLocations" },
            codes: [PERMISSIONS.sparepartLocationsManage],
          },
        ],
      },
    ],
  },
  {
    id: "training",
    label: { source: "nav", key: "training" },
    children: [
      {
        id: "training-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.trainingOverviewView],
      },
      {
        id: "training-activities",
        label: { source: "nav", key: "management" },
        codes: [
          PERMISSIONS.trainingSessionRead,
          PERMISSIONS.trainingSessionCreate,
          PERMISSIONS.trainingSessionUpdate,
          PERMISSIONS.trainingSessionDelete,
        ],
      },
    ],
  },
  {
    id: "report",
    label: { source: "nav", key: "report" },
    children: [
      {
        id: "report-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.reportOverviewView],
      },
      {
        id: "report-management",
        label: { source: "nav", key: "management" },
        codes: [
          PERMISSIONS.reportLineRead,
          PERMISSIONS.reportLineCreate,
          PERMISSIONS.reportLineUpdate,
          PERMISSIONS.reportLineDelete,
          PERMISSIONS.reportSubmissionSubmit,
          PERMISSIONS.reportSubmissionReopen,
        ],
      },
      {
        id: "report-projects",
        label: { source: "nav", key: "reportProjects" },
        codes: [
          PERMISSIONS.reportProjectRead,
          PERMISSIONS.reportProjectCreate,
          PERMISSIONS.reportProjectUpdate,
          PERMISSIONS.reportProjectDelete,
        ],
      },
    ],
  },
  {
    id: "organization",
    label: { source: "nav", key: "organization" },
    children: [
      {
        id: "organization-overview",
        label: { source: "nav", key: "overview" },
        codes: [PERMISSIONS.organizationOverviewView],
      },
      {
        id: "organization-employees",
        label: { source: "nav", key: "moduleManagement" },
        codes: [
          PERMISSIONS.organizationEmployeeRead,
          PERMISSIONS.organizationEmployeeCreate,
          PERMISSIONS.organizationEmployeeUpdate,
          PERMISSIONS.organizationEmployeeDelete,
          PERMISSIONS.organizationPositionManage,
        ],
      },
      {
        id: "organization-shift",
        label: { source: "nav", key: "shift" },
        codes: [PERMISSIONS.organizationShiftRead, PERMISSIONS.organizationShiftManage],
      },
      {
        id: "organization-attendance",
        label: { source: "nav", key: "attendance" },
        codes: [PERMISSIONS.organizationAttendanceRead, PERMISSIONS.organizationAttendanceManage],
      },
    ],
  },
  {
    id: "settings",
    label: { source: "nav", key: "userManagement" },
    children: [
      {
        id: "settings-access",
        label: { source: "settings", key: "permissionsAccess" },
        codes: [PERMISSIONS.settingsAccess],
      },
      {
        id: "settings-roles",
        label: { source: "nav", key: "settingsRoles" },
        codes: [PERMISSIONS.adminRolesManage],
      },
      {
        id: "settings-accounts",
        label: { source: "nav", key: "settingsAccounts" },
        codes: [PERMISSIONS.adminAccountsManage],
      },
    ],
  },
];

export type PermissionTreeNode = {
  id: string;
  label: PermissionTreeLabel;
  permissions: PermissionRow[];
  children: PermissionTreeNode[];
};

function collectCodes(def: PermissionTreeDef): string[] {
  const own = def.codes ?? [];
  const nested = (def.children ?? []).flatMap(collectCodes);
  return [...own, ...nested];
}

function buildNode(
  def: PermissionTreeDef,
  byCode: Map<string, PermissionRow>
): PermissionTreeNode | null {
  const permissions = (def.codes ?? [])
    .map((code) => byCode.get(code))
    .filter((p): p is PermissionRow => Boolean(p));

  const children = (def.children ?? [])
    .map((child) => buildNode(child, byCode))
    .filter((n): n is PermissionTreeNode => n !== null);

  if (permissions.length === 0 && children.length === 0) return null;

  return {
    id: def.id,
    label: def.label,
    permissions,
    children,
  };
}

/** Map API permissions into the sidebar tree; leftovers go under Other. */
export function groupPermissions(permissions: PermissionRow[]): PermissionTreeNode[] {
  const byCode = new Map(permissions.map((p) => [p.code, p]));
  const claimed = new Set(PERMISSION_TREE.flatMap(collectCodes));

  const nodes = PERMISSION_TREE.map((def) => buildNode(def, byCode)).filter(
    (n): n is PermissionTreeNode => n !== null
  );

  const other = permissions.filter((p) => !claimed.has(p.code));
  if (other.length > 0) {
    nodes.push({
      id: "other",
      label: { source: "settings", key: "permissionsOther" },
      permissions: other,
      children: [],
    });
  }

  return nodes;
}

export function collectPermissionIds(node: PermissionTreeNode): number[] {
  const ids = node.permissions.map((p) => p.id);
  for (const child of node.children) {
    ids.push(...collectPermissionIds(child));
  }
  return ids;
}
