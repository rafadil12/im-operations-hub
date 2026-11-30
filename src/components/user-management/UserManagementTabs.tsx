"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { useLang } from "@/lib/i18n";

type Tab = {
  label: string;
  href: string;
  exact?: boolean;
};

export function UserManagementTabs() {
  const pathname = usePathname();
  const { t } = useLang();
  const {
    canAccessSettings,
    canManageAccounts,
    canViewOrganizationEmployees,
    canManageOrganizationPositions,
    canManageConfiguration,
    canManageRoles,
  } = useRoleAccess();

  const tabs = [
    canAccessSettings
      ? { label: t.nav.userManagementPeople, href: "/user-management", exact: true }
      : null,
    canManageAccounts
      ? { label: t.nav.settingsAccounts, href: "/user-management/accounts" }
      : null,
    canViewOrganizationEmployees
      ? { label: t.nav.userManagementEmployees, href: "/user-management/employees" }
      : null,
    canManageOrganizationPositions
      ? { label: t.nav.userManagementPositions, href: "/user-management/positions" }
      : null,
    canManageConfiguration
      ? { label: t.nav.userManagementPic, href: "/user-management/pic" }
      : null,
    canManageRoles ? { label: t.nav.settingsRoles, href: "/user-management/roles" } : null,
  ].filter((tab): tab is Tab => tab !== null);

  if (!tabs.length) return null;

  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={[
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              active
                ? "bg-accent-soft text-text"
                : "border border-border text-text-muted hover:bg-surface-hover hover:text-text",
            ].join(" ")}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
