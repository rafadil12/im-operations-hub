"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImOneLogo } from "@/components/brand/ImOneLogo";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { useLang } from "@/lib/i18n";
import { SidebarNav } from "./SidebarNav";
import { navItems, settingsAdminOnly, type NavChild } from "./sidebarConfig";
import { flattenNavLeaves, isSparepartLeafVisible } from "./sidebarNavUtils";

// Survives AppShell remounts during client-side navigations.
let cachedOpenMenus: Record<string, boolean> = {};
let cachedCollapsed = false;

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useLang();
  const {
    canViewOverview,
    canViewDailyRecords,
    canViewDailyAnalysis,
    canManageConfiguration,
    canViewItsmOverview,
    canViewItsmRequests,
    canViewItsmAnalysis,
    canViewSafetyOverview,
    canViewSafetySubmissions,
    canCreateSafetySubmission,
    canUpdateSafetySubmission,
    canViewTrainingOverview,
    canViewTrainingSessions,
    canCreateTrainingSession,
    canUpdateTrainingSession,
    canViewReportOverview,
    canViewReportLines,
    canViewReportProjects,
    canViewSparepartOverview,
    canViewSparepartStock,
    canViewSparepartDocuments,
    canViewSparepartHistory,
    canPostSparepartDocument,
    canViewSparepartMaterials,
    canManageSparepartLocations,
    canViewOrganizationOverview,
    canViewOrganizationEmployees,
    canManageOrganizationPositions,
    canViewOrganizationShift,
    canManageOrganizationShift,
    canViewOrganizationAttendance,
    canManageOrganizationAttendance,
    canAccessSettings,
    canManageRoles,
    canManageAccounts,
  } = useRoleAccess();
  const [collapsed, setCollapsed] = useState(cachedCollapsed);
  const [openMenus, setOpenMenus] = useState(cachedOpenMenus);
  const [flyoutKey, setFlyoutKey] = useState<string | null>(null);
  const [flyoutPos, setFlyoutPos] = useState({ top: 0, left: 0 });
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  const visibleNavItems = useMemo(() => {
    return navItems
      .filter((item) => {
        if (item.id === "dashboard") return canViewOverview;
        if (item.id === "user-management" || item.id === "logs-center") {
          return !settingsAdminOnly || canAccessSettings;
        }
        if (item.id === "itsm") {
          return canViewItsmOverview || canViewItsmRequests || canViewItsmAnalysis;
        }
        if (item.id === "daily-operation") {
          return canViewDailyRecords || canViewDailyAnalysis || canManageConfiguration;
        }
        if (item.id === "safety") {
          return canViewSafetyOverview || canViewSafetySubmissions;
        }
        if (item.id === "training") {
          return (
            canViewTrainingOverview ||
            canViewTrainingSessions ||
            canCreateTrainingSession ||
            canUpdateTrainingSession
          );
        }
        if (item.id === "sparepart") {
          return (
            canViewSparepartOverview ||
            canViewSparepartStock ||
            canPostSparepartDocument ||
            canViewSparepartDocuments ||
            canViewSparepartHistory ||
            canViewSparepartMaterials ||
            canManageSparepartLocations
          );
        }
        if (item.id === "organization") {
          return (
            canViewOrganizationOverview ||
            canViewOrganizationEmployees ||
            canViewOrganizationShift ||
            canManageOrganizationShift ||
            canViewOrganizationAttendance ||
            canManageOrganizationAttendance
          );
        }
        if (item.id === "report") {
          return canViewReportOverview || canViewReportLines || canViewReportProjects;
        }
        return true;
      })
      .map((item) => {
        if (item.id === "user-management" && item.children) {
          const canSee = (id: string) => {
            if (id === "roles") return canManageRoles;
            if (id === "accounts" || id === "users") return canManageAccounts;
            if (id === "members" || id === "employees") return canViewOrganizationEmployees;
            if (id === "positions") return canManageOrganizationPositions;
            if (id === "pic") return canManageConfiguration;
            return true;
          };
          const filterTree = (children: NavChild[]): NavChild[] =>
            children.flatMap((child) => {
              const nested = child.children ? filterTree(child.children) : undefined;
              const visible = canSee(child.id);
              if (nested) {
                if (!nested.length && !visible) return [];
                if (!nested.length) {
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop nested children from the flattened leaf
                  const { children: _children, ...leaf } = child;
                  return visible && leaf.href ? [leaf] : [];
                }
                return [{ ...child, children: nested, href: visible ? child.href : undefined }];
              }
              return visible ? [child] : [];
            });
          return { ...item, children: filterTree(item.children) };
        }
        if (item.id === "itsm" && item.children) {
          return {
            ...item,
            children: item.children.filter((child) => {
              if (child.id === "overview") return canViewItsmOverview;
              if (child.id === "management") return canViewItsmRequests;
              if (child.id === "analysis") return canViewItsmAnalysis;
              return true;
            }),
          };
        }
        if (item.id === "daily-operation" && item.children) {
          return {
            ...item,
            children: item.children.filter((child) => {
              if (child.id === "activities") return canViewDailyRecords;
              if (child.id === "insights") return canViewDailyAnalysis;
              if (child.id === "configuration") return canManageConfiguration;
              return true;
            }),
          };
        }
        if (item.id === "safety" && item.children) {
          return {
            ...item,
            children: item.children.filter((child) => {
              if (child.id === "overview") return canViewSafetyOverview;
              if (child.id === "management") {
                return (
                  canViewSafetySubmissions || canCreateSafetySubmission || canUpdateSafetySubmission
                );
              }
              return true;
            }),
          };
        }
        if (item.id === "training" && item.children) {
          return {
            ...item,
            children: item.children.filter((child) => {
              if (child.id === "overview") return canViewTrainingOverview;
              if (child.id === "session") {
                return (
                  canViewTrainingSessions ||
                  canCreateTrainingSession ||
                  canUpdateTrainingSession
                );
              }
              return true;
            }),
          };
        }
        if (item.id === "sparepart" && item.children) {
          const sparepartAccess = {
            canViewSparepartStock,
            canPostSparepartDocument,
            canViewSparepartDocuments,
            canViewSparepartHistory,
            canViewSparepartMaterials,
            canManageSparepartLocations,
          };

          return {
            ...item,
            children: item.children
              .map((child) => {
                if (child.id === "overview") {
                  return canViewSparepartOverview ? child : null;
                }
                if (child.id === "management" && child.children) {
                  const nested = child.children
                    .map((leaf) => {
                      if (leaf.children?.length) {
                        const inner = leaf.children.filter((innerLeaf) =>
                          isSparepartLeafVisible(innerLeaf.id, sparepartAccess)
                        );
                        if (!inner.length) return null;
                        return { ...leaf, children: inner };
                      }
                      return isSparepartLeafVisible(leaf.id, sparepartAccess) ? leaf : null;
                    })
                    .filter((leaf): leaf is NavChild => leaf !== null);
                  if (!nested.length) return null;
                  return { ...child, children: nested };
                }
                return child;
              })
              .filter((child): child is NavChild => child !== null),
          };
        }
        if (item.id === "report" && item.children) {
          return {
            ...item,
            children: item.children
              .map((child) => {
                if (child.id === "overview") {
                  return canViewReportOverview ? child : null;
                }
                if (child.id === "weekly-report" && child.children) {
                  const nested = child.children
                    .map((leaf) => {
                      if (leaf.id === "summary" || leaf.id === "reports") {
                        return canViewReportLines ? leaf : null;
                      }
                      return leaf;
                    })
                    .filter((leaf): leaf is NavChild => leaf !== null);
                  if (!nested.length) return null;
                  return { ...child, children: nested };
                }
                if (child.id === "projects") {
                  return canViewReportProjects ? child : null;
                }
                return child;
              })
              .filter((child): child is NavChild => child !== null),
          };
        }
        if (item.id === "organization" && item.children) {
          const canAttendance =
            canViewOrganizationAttendance || canManageOrganizationAttendance;
          return {
            ...item,
            children: item.children
              .map((child) => {
                if (child.id === "overview") {
                  return canViewOrganizationOverview ? child : null;
                }
                if (child.id === "shift") {
                  return canViewOrganizationShift || canManageOrganizationShift
                    ? child
                    : null;
                }
                if (child.id === "attendance") {
                  return canAttendance ? child : null;
                }
                return child;
              })
              .filter((child): child is NavChild => child !== null),
          };
        }
        return item;
      })
      .filter((item) => {
        if (item.children) {
          return Boolean(item.children.length);
        }
        return true;
      });
  }, [
    canAccessSettings,
    canCreateSafetySubmission,
    canManageAccounts,
    canManageConfiguration,
    canManageRoles,
    canManageSparepartLocations,
    canPostSparepartDocument,
    canUpdateSafetySubmission,
    canViewDailyAnalysis,
    canViewDailyRecords,
    canViewItsmAnalysis,
    canViewItsmOverview,
    canViewItsmRequests,
    canViewOverview,
    canViewSafetyOverview,
    canViewSafetySubmissions,
    canViewTrainingOverview,
    canViewTrainingSessions,
    canCreateTrainingSession,
    canUpdateTrainingSession,
    canViewReportOverview,
    canViewReportLines,
    canViewReportProjects,
    canViewSparepartDocuments,
    canViewSparepartHistory,
    canViewSparepartMaterials,
    canViewSparepartOverview,
    canViewSparepartStock,
    canViewOrganizationOverview,
    canViewOrganizationEmployees,
    canManageOrganizationPositions,
    canViewOrganizationShift,
    canManageOrganizationShift,
    canViewOrganizationAttendance,
    canManageOrganizationAttendance,
  ]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      cachedCollapsed = next;
      return next;
    });
    setFlyoutKey(null);
  };

  const updateOpenMenus = (updater: (prev: Record<string, boolean>) => Record<string, boolean>) => {
    setOpenMenus((prev) => {
      const next = updater(prev);
      cachedOpenMenus = next;
      return next;
    });
  };

  // Flyout uses fixed positioning so the scrollable nav cannot clip it.
  const syncFlyoutPos = useCallback(
    (key: string) => {
      const rect = triggerRefs.current[key]?.getBoundingClientRect();
      if (!rect) return;
      const children = visibleNavItems.find((item) => item.id === key)?.children ?? [];
      const childCount = flattenNavLeaves(children).length;
      const height = flyoutRef.current?.offsetHeight ?? childCount * 40 + 12;
      const top = Math.min(rect.top, Math.max(8, window.innerHeight - height - 8));
      setFlyoutPos({ top, left: rect.right + 8 });
    },
    [visibleNavItems]
  );

  useEffect(() => {
    if (!flyoutKey) return;

    const sync = () => syncFlyoutPos(flyoutKey);
    sync();

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (flyoutRef.current?.contains(target) || triggerRefs.current[flyoutKey]?.contains(target)) {
        return;
      }
      setFlyoutKey(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFlyoutKey(null);
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);

    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
    };
  }, [flyoutKey, syncFlyoutPos]);

  return (
    <aside
      className={[
        "relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar-bg text-sidebar-text transition-[width] duration-300 ease-in-out",
        collapsed ? "w-[var(--sidebar-collapsed-width)]" : "w-[var(--sidebar-width)]",
      ].join(" ")}
    >
      <div
        className={[
          "flex h-[var(--topbar-height)] shrink-0 items-center border-b border-sidebar-border-subtle transition-all duration-300 ease-in-out",
          collapsed ? "justify-center px-2" : "justify-between gap-2 px-4",
        ].join(" ")}
      >
        {collapsed ? (
          // Collapsed: the mark doubles as the expand control so the header
          // stays a single row aligned with the topbar.
          <button
            type="button"
            onClick={toggleCollapsed}
            className="rounded-md p-1 transition-colors hover:bg-sidebar-hover"
            aria-label={t.nav.expandSidebar}
            aria-expanded={false}
            title={t.nav.expandSidebar}
          >
            <ImOneLogo variant="mark" />
          </button>
        ) : (
          <>
            <ImOneLogo
              variant="full"
              className="min-w-0 flex-1 overflow-hidden text-sidebar-text"
            />
            <button
              type="button"
              onClick={toggleCollapsed}
              className="shrink-0 rounded-md p-1.5 text-sidebar-text-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text"
              aria-label={t.nav.collapseSidebar}
              aria-expanded
            >
              <span aria-hidden className="block text-base leading-none">
                ☰
              </span>
            </button>
          </>
        )}
      </div>
      <SidebarNav
        pathname={pathname}
        t={t}
        collapsed={collapsed}
        visibleNavItems={visibleNavItems}
        openMenus={openMenus}
        flyoutKey={flyoutKey}
        flyoutPos={flyoutPos}
        triggerRefs={triggerRefs}
        flyoutRef={flyoutRef}
        setFlyoutKey={setFlyoutKey}
        updateOpenMenus={updateOpenMenus}
      />
    </aside>
  );
}
