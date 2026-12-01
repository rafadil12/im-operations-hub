import { redirect } from "next/navigation";

/** Kept so the route exists. Visitors are sent to User Management → Operation PIC. */
export default function ConfigurationUsersRedirectPage() {
  redirect("/user-management/pic");
}
