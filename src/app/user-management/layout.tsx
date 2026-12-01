import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AdminGate } from "@/components/settings/AdminGate";

export default function UserManagementLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell title="User Management">
      <AdminGate>{children}</AdminGate>
    </AppShell>
  );
}
