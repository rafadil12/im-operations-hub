import { pageMetadata } from "@/lib/seo";
import { AdminGate } from "@/components/settings/AdminGate";
import { PositionsManager } from "@/components/user-management/PositionsManager";

export const metadata = pageMetadata({
  title: "Positions · User Management",
  description: "Manage job positions and hierarchy levels used by employee records.",
  path: "/user-management/positions",
});

export default function UserManagementPositionsPage() {
  return (
    <AdminGate require="positions">
      <PositionsManager />
    </AdminGate>
  );
}
