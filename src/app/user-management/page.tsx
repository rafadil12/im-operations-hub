import { pageMetadata } from "@/lib/seo";
import { PeopleManager } from "@/components/user-management/PeopleManager";

export const metadata = pageMetadata({
  title: "People · User Management",
  description: "Accounts, employee records, and PIC status for every person in one view.",
  path: "/user-management",
});

export default function UserManagementPeoplePage() {
  return <PeopleManager />;
}
