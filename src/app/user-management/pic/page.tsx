import { pageMetadata } from "@/lib/seo";
import { AdminGate } from "@/components/settings/AdminGate";
import { PicManager } from "@/components/daily-operation/configuration/PicManager";

export const metadata = pageMetadata({
  title: "PIC · User Management",
  description: "Assign login accounts that can appear as PIC on Daily Operation activities.",
  path: "/user-management/pic",
});

export default function UserManagementPicPage() {
  return (
    <AdminGate require="configuration">
      <PicManager showTabs={false} />
    </AdminGate>
  );
}
