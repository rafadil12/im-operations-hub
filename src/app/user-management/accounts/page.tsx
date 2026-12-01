import { pageMetadata } from "@/lib/seo";
import { AdminGate } from "@/components/settings/AdminGate";
import { AccountsManager } from "@/components/settings/AccountsManager";

export const metadata = pageMetadata({
  title: "Accounts · User Management",
  description: "Assign roles to login accounts.",
  path: "/user-management/accounts",
});

export default function UserManagementAccountsPage() {
  return (
    <AdminGate require="accounts">
      <AccountsManager />
    </AdminGate>
  );
}
