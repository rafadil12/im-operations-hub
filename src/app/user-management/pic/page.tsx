import { redirect } from "next/navigation";

/** PIC is managed on Users (Accounts). Keep the route for old bookmarks. */
export default function UserManagementPicPage() {
  redirect("/user-management/accounts");
}
