import { pageMetadata } from "@/lib/seo";
import { AdminGate } from "@/components/settings/AdminGate";
import { EmployeesManager } from "@/components/user-management/EmployeesManager";

export const metadata = pageMetadata({
  title: "Employees · User Management",
  description: "Employee records, reporting lines, and organization flags.",
  path: "/user-management/employees",
});

export default function UserManagementEmployeesPage() {
  return (
    <AdminGate require="employees">
      <EmployeesManager />
    </AdminGate>
  );
}
