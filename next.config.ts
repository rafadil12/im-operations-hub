import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["10.8.11.44"],
  reactCompiler: true,
  async redirects() {
    return [
      {
        source: "/daily-operation",
        destination: "/daily-operation/activities",
        permanent: true,
      },
      {
        source: "/daily-operation/management",
        destination: "/daily-operation/activities",
        permanent: true,
      },
      {
        source: "/daily-operation/analysis",
        destination: "/daily-operation/insights",
        permanent: true,
      },
      {
        source: "/daily-operation/master",
        destination: "/daily-operation/configuration/categories",
        permanent: true,
      },
      {
        source: "/daily-operation/master/:path*",
        destination: "/daily-operation/configuration/:path*",
        permanent: true,
      },
      {
        source: "/daily-operation/configuration/users",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/user-management/pic",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/user-management/employees",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/organization/employees",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/organization/overview",
        destination: "/organization/summary",
        permanent: true,
      },
      {
        source: "/organization/attendance/overview",
        destination: "/organization/attendance",
        permanent: true,
      },
      {
        source: "/organization/attendance/daily-attendance",
        destination: "/organization/attendance",
        permanent: true,
      },
      {
        source: "/organization/attendance/leave",
        destination: "/organization/leave",
        permanent: true,
      },
      {
        source: "/settings",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/user-management",
        destination: "/user-management/accounts",
        permanent: false,
      },
      {
        source: "/settings/roles",
        destination: "/user-management/roles",
        permanent: true,
      },
      {
        source: "/settings/accounts",
        destination: "/user-management/accounts",
        permanent: true,
      },
      {
        source: "/training/activities",
        destination: "/training/session",
        permanent: true,
      },
      {
        source: "/report/management",
        destination: "/report/summary",
        permanent: true,
      },
      {
        source: "/settings/audit",
        destination: "/logs-center",
        permanent: false,
      },
      {
        source: "/settings/log-account",
        destination: "/logs-center",
        permanent: false,
      },
      {
        source: "/api/settings/audit",
        destination: "/api/logs-center",
        permanent: false,
      },
      {
        source: "/api/settings/log-account",
        destination: "/api/logs-center",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
