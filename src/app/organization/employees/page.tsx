"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SkeletonPage } from "@/components/ui/skeletons";

/** Employees moved to User Management. */
export default function OrganizationEmployeesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/user-management/employees");
  }, [router]);

  return <SkeletonPage />;
}
