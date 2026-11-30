import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AdminGate } from "@/components/settings/AdminGate";
import { UserManagementTabs } from "@/components/user-management/UserManagementTabs";

export default function UserManagementLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell title="User Management">
      <AdminGate>
        <UserManagementTabs />
        {children}
      </AdminGate>
    </AppShell>
  );
}
