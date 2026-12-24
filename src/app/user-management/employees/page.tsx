import { redirect } from "next/navigation";

/** Employee management is merged into Account. Keep route for old bookmarks. */
export default function UserManagementEmployeesPage() {
  redirect("/user-management/accounts");
}
