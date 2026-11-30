import { pageMetadata } from "@/lib/seo";
import { AdminGate } from "@/components/settings/AdminGate";
import { RolesManager } from "@/components/settings/RolesManager";

export const metadata = pageMetadata({
  title: "Roles · User Management",
  description: "Manage application roles and their permissions.",
  path: "/user-management/roles",
});

export default function UserManagementRolesPage() {
  return (
    <AdminGate require="roles">
      <RolesManager />
    </AdminGate>
  );
}
