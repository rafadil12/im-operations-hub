import { redirect } from "next/navigation";

/** Kept so the route exists. Visitors are sent to User Management → Users. */
export default function DailyOperationUsersPage() {
  redirect("/user-management/accounts");
}
