"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { SkeletonPage } from "@/components/ui/skeletons";
import { getRoleAccess } from "@/lib/auth/access";
import { useLang } from "@/lib/i18n";

type Props = {
  children: React.ReactNode;
  /** Module / page capability gate. */
  require?:
    | "settings"
    | "configuration"
    | "roles"
    | "accounts"
    | "employees"
    | "positions"
    | "logs-center";
};

export function AdminGate({ children, require = "settings" }: Props) {
  const { account, loading } = useAuth();
  const router = useRouter();
  const { t } = useLang();
  const access = getRoleAccess(account);
  const canEnter =
    require === "configuration"
      ? access.canManageConfiguration
      : require === "roles"
        ? access.canManageRoles
        : require === "accounts"
          ? access.canManageAccounts
          : require === "employees"
            ? access.canViewOrganizationEmployees
            : require === "positions"
              ? access.canManageOrganizationPositions
              : require === "logs-center"
                ? access.canViewLogsCenter
                : access.canAccessSettings;

  useEffect(() => {
    if (loading) return;
    if (!account) {
      router.replace("/login");
      return;
    }
    if (!canEnter) {
      if (require === "roles" && access.canManageAccounts) {
        router.replace("/user-management/accounts");
        return;
      }
      if (require === "accounts" && access.canManageRoles) {
        router.replace("/user-management/roles");
        return;
      }
      router.replace("/");
    }
  }, [
    access.canManageAccounts,
    access.canManageRoles,
    account,
    canEnter,
    loading,
    require,
    router,
  ]);

  if (loading) {
    return <SkeletonPage />;
  }

  if (!account || !canEnter) {
    return (
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center text-sm text-text-muted">
        {require === "logs-center" ? t.logsCenter.accessDenied : t.settings.adminOnly}
      </div>
    );
  }

  return <>{children}</>;
}
