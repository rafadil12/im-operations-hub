"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { OrganizationGate } from "@/components/organization/OrganizationGate";
import { HolidaysPanel } from "@/components/organization/shift/HolidaysPanel";
import { ghostButton } from "@/components/organization/shift/ShiftUi";
import { useLang } from "@/lib/i18n";

export default function ShiftHolidaysPage() {
  const { lang } = useLang();
  const isCn = lang === "cn";

  return (
    <OrganizationGate
      allow={(access) => access.canViewOrganizationShift || access.canManageOrganizationShiftHoliday}
    >
      <AppShell title={isCn ? "国家法定节假日" : "National Holidays"}>
        <div className="min-h-full space-y-4 p-4 md:p-6">
          <Link href="/organization/shift?tab=holidays" className={ghostButton}>
            <ChevronLeft size={15} />
            {isCn ? "返回排班" : "Back to Shift"}
          </Link>
          <HolidaysPanel />
        </div>
      </AppShell>
    </OrganizationGate>
  );
}
