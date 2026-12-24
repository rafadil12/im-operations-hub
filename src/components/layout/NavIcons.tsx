import type { ReactElement, ReactNode } from "react";

type NavIconProps = {
  active?: boolean;
  className?: string;
};

type DuotoneProps = NavIconProps & {
  children: (colors: { primary: string; accent: string; cutout: string }) => ReactNode;
};

function DuotoneSvg({ active, className, children }: DuotoneProps) {
  const primary = active ? "#ffffff" : "var(--sidebar-text)";
  const accent = active ? "#ffffff" : "var(--sidebar-active)";
  const cutout = active ? "var(--sidebar-active)" : "var(--sidebar-bg)";

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={["size-4 shrink-0", className].filter(Boolean).join(" ")}
    >
      {children({ primary, accent, cutout })}
    </svg>
  );
}

/** 2×2 dashboard grid */
export function OverviewIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <rect x="3" y="3" width="8" height="8" rx="1.5" fill={primary} />
          <rect x="13" y="3" width="8" height="8" rx="1.5" fill={accent} />
          <rect x="3" y="13" width="8" height="8" rx="1.5" fill={accent} />
          <rect x="13" y="13" width="8" height="8" rx="1.5" fill={primary} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Headset — blue mic tip */
export function ItsmIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path
            d="M4.5 12a7.5 7.5 0 0 1 15 0"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <rect x="3" y="11.5" width="3.5" height="6" rx="1.5" fill={primary} />
          <rect x="17.5" y="11.5" width="3.5" height="6" rx="1.5" fill={primary} />
          <path
            d="M19.25 17.5v1.25a2.25 2.25 0 0 1-2.25 2.25h-2"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="14.5" cy="20.75" r="1.35" fill={accent} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Clipboard — blue list markers */
export function DailyOperationIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path
            d="M8 4.75h-.75A2.25 2.25 0 0 0 5 7v12.25A2.25 2.25 0 0 0 7.25 21.5h9.5A2.25 2.25 0 0 0 19 19.25V7a2.25 2.25 0 0 0-2.25-2.25H16"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <rect x="8" y="3" width="8" height="3.5" rx="1.25" stroke={primary} strokeWidth="1.75" />
          <circle cx="9.25" cy="10.5" r="0.9" fill={accent} />
          <circle cx="9.25" cy="14" r="0.9" fill={accent} />
          <circle cx="9.25" cy="17.5" r="0.9" fill={accent} />
          <path
            d="M11.5 10.5h4M11.5 14h4M11.5 17.5h3"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity={0.55}
          />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Shield with medical cross (Safety) */
export function SafetyIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path
            d="M12 2.4 19.6 5.6v5.1c0 4.95-3.2 8.7-7.6 10-4.4-1.3-7.6-5.05-7.6-10V5.6L12 2.4Z"
            fill={primary}
          />
          {/* Rounded medical cross */}
          <rect x="10.85" y="8.1" width="2.3" height="7.8" rx="1.15" fill={accent} />
          <rect x="8.1" y="10.85" width="7.8" height="2.3" rx="1.15" fill={accent} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Gear + wrench overlay */
export function SparepartIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent, cutout }) => (
        <>
          <rect x="10.75" y="2.5" width="2.5" height="4" rx="0.6" fill={primary} />
          <rect
            x="10.75"
            y="2.5"
            width="2.5"
            height="4"
            rx="0.6"
            fill={primary}
            transform="rotate(60 12 12)"
          />
          <rect
            x="10.75"
            y="2.5"
            width="2.5"
            height="4"
            rx="0.6"
            fill={primary}
            transform="rotate(120 12 12)"
          />
          <rect
            x="10.75"
            y="2.5"
            width="2.5"
            height="4"
            rx="0.6"
            fill={primary}
            transform="rotate(180 12 12)"
          />
          <rect
            x="10.75"
            y="2.5"
            width="2.5"
            height="4"
            rx="0.6"
            fill={primary}
            transform="rotate(240 12 12)"
          />
          <rect
            x="10.75"
            y="2.5"
            width="2.5"
            height="4"
            rx="0.6"
            fill={primary}
            transform="rotate(300 12 12)"
          />
          <circle cx="12" cy="12" r="5.1" fill={primary} />
          <circle cx="12" cy="12" r="2.1" fill={cutout} />
          <path
            d="M15.9 4.4c.28-.28.74-.28 1.02 0l1.9 1.9c.28.28.28.74 0 1.02l-.78.78-2.92-2.92.78-.78Zm-1.1 1.1 2.92 2.92-4.05 4.05c-.14.14-.32.23-.5.28l-1.6.3a.34.34 0 0 1-.4-.4l.3-1.6c.05-.18.14-.36.28-.5l4.05-4.05Z"
            fill={accent}
          />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Two people — rear figure blue */
export function OrganizationIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <circle cx="15.5" cy="8" r="2.6" fill={accent} />
          <path
            d="M20.5 18.5c0-2.35-2.15-4.25-4.8-4.25-.7 0-1.35.12-1.95.35 1.85.7 3.15 2.35 3.15 4.3v.6h3.6v-.6Z"
            fill={accent}
          />
          <circle cx="9.5" cy="8.25" r="3" fill={primary} />
          <path d="M3.5 18.75c0-2.9 2.7-5.25 6-5.25s6 2.35 6 5.25v.5H3.5v-.5Z" fill={primary} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Document + pie chart accent */
export function ReportIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path
            d="M7 3.5h7.5L19 8v11.5A2 2 0 0 1 17 21.5H7A2 2 0 0 1 5 19.5v-14A2 2 0 0 1 7 3.5Z"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M14.5 3.5V8H19" stroke={primary} strokeWidth="1.75" strokeLinejoin="round" />
          <path
            d="M14.25 17.75a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2Z"
            fill={accent}
            opacity={0.35}
          />
          <path d="M14.25 11.55v3.1h3.1A3.1 3.1 0 0 0 14.25 11.55Z" fill={accent} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Graduation cap — blue mortarboard */
export function TrainingIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path d="M2.5 10.25 12 5.5l9.5 4.75L12 15 2.5 10.25Z" fill={accent} />
          <path
            d="M6.5 12.5v4.25c0 .4.9 1.75 5.5 1.75s5.5-1.35 5.5-1.75V12.5"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M21.5 10.25v5.5" stroke={primary} strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="21.5" cy="16.5" r="1.1" fill={accent} />
        </>
      )}
    </DuotoneSvg>
  );
}

/** Horizontal sliders — blue knobs */
export function SettingsIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent }) => (
        <>
          <path
            d="M4 7h16M4 12h16M4 17h16"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="8" cy="7" r="2.15" fill={accent} />
          <circle cx="15" cy="12" r="2.15" fill={accent} />
          <circle cx="10" cy="17" r="2.15" fill={accent} />
        </>
      )}
    </DuotoneSvg>
  );
}

/**
 * User management — gear, cycle arrows, and a person in a suit.
 * Source: https://www.svgrepo.com/svg/18787/management
 * License: SVG Repo License (https://www.svgrepo.com/page/licensing/).
 * Original viewBox is 0 0 297 297; scaled into the 24×24 nav icon grid.
 */
export function UserManagementIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent, cutout }) => (
        <g transform="scale(0.0808)">
          {/* Gear */}
          <path
            fill={primary}
            d="m112.632,185.074l6.88-3.972c2.804-1.619 3.765-5.205 2.146-8.01l-13.036-22.579c-1.086-1.881-3.057-2.933-5.083-2.933-0.995,0-2.003,0.253-2.926,0.787l-6.88,3.972c-0.945,0.545-1.947,0.794-2.923,0.794-3.063,0-5.872-2.449-5.872-5.872v-7.944c0-3.238-2.625-5.864-5.864-5.864h-26.073c-3.238,0-5.864,2.625-5.864,5.864v7.944c0,3.423-2.81,5.872-5.872,5.872-0.976,0-1.978-0.249-2.923-0.794l-6.88-3.972c-0.923-0.533-1.932-0.786-2.926-0.787-2.027,0-3.997,1.052-5.083,2.933l-13.036,22.579c-1.619,2.805-0.658,6.391 2.146,8.01l6.88,3.972c3.909,2.257 3.909,7.899 0,10.156l-6.88,3.972c-2.805,1.619-3.765,5.205-2.146,8.01l13.036,22.579c1.086,1.881 3.057,2.933 5.083,2.933 0.995,0 2.003-0.254 2.926-0.787l6.88-3.972c0.945-0.545 1.947-0.794 2.923-0.794 3.063,0 5.872,2.449 5.872,5.872v7.944c0,3.238 2.625,5.864 5.864,5.864h26.072c3.238,0 5.864-2.625 5.864-5.864v-7.944c0-3.423 2.81-5.872 5.872-5.872 0.976,0 1.978,0.249 2.923,0.794l6.88,3.972c0.923,0.533 1.932,0.787 2.926,0.787 2.027,0 3.997-1.052 5.083-2.933l13.036-22.579c1.619-2.805 0.658-6.391-2.146-8.01l-6.88-3.972c-3.908-2.257-3.908-7.9 0.001-10.156zm-46.594,22.474c-9.608,0-17.396-7.789-17.396-17.396 0-9.608 7.789-17.396 17.396-17.396s17.396,7.789 17.396,17.396c0,9.607-7.789,17.396-17.396,17.396z"
          />
          {/* Cycle arrows */}
          <path
            fill={primary}
            d="m108.109,23.659c-3.146-3.144-8.243-3.144-11.389,0-3.145,3.146-3.145,8.244 0,11.389l14.39,14.389c-52.889,2.619-95.701,44.162-100.334,96.506l1.19-2.062c3.406-5.9 9.756-9.565 16.57-9.564 0.144,0 0.287,0.013 0.431,0.017 9.074-37.721 41.965-66.251 81.815-68.729l-14.062,14.061c-3.145,3.145-3.145,8.244 0,11.389 1.573,1.572 3.633,2.358 5.694,2.358s4.122-0.786 5.694-2.358l28.004-28.004c1.51-1.511 2.358-3.559 2.358-5.694 0-2.136-0.848-4.184-2.358-5.694l-28.003-28.004z"
          />
          <path
            fill={primary}
            d="m287.37,162.933c-0.673,9.215-8.233,14.858-17.45,15.526-7.062,40.425-41.207,71.64-82.979,74.237l14.061-14.061c3.145-3.146 3.145-8.244 0-11.389-3.146-3.144-8.243-3.144-11.389,0l-28.003,28.004c-3.145,3.146-3.145,8.244 0,11.389l28.003,28.003c1.573,1.572 3.633,2.358 5.694,2.358s4.122-0.786 5.694-2.358c3.145-3.145 3.145-8.244 0-11.389l-14.389-14.389c56.028-2.774 100.758-49.227 100.758-105.931z"
          />
          {/* Person: head + shoulders */}
          <path
            fill={accent}
            d="m209.868,64.857c17.881,0 32.428-14.547 32.428-32.428 0-17.882-14.547-32.429-32.428-32.429-17.881,0-32.428,14.547-32.428,32.428 0,17.881 14.547,32.429 32.428,32.429z"
          />
          <path
            fill={accent}
            d="m273.039,152.276v-44.58c0-12.34-7.93-23.283-19.657-27.124l-.054-.018-17.152-2.84c-1.46-0.449-3.02,0.324-3.545,1.764l-19.462,53.399c-1.123,3.081-5.48,3.081-6.602,0l-19.462-53.399c-0.424-1.163-1.522-1.892-2.698-1.892-0.279,0-17.999,2.964-17.999,2.964-11.823,3.94-19.723,14.9-19.723,27.294v44.432c0,6.659 5.398,12.056 12.056,12.056h102.241c6.66-2.84217e-14 12.057-5.398 12.057-12.056z"
          />
          {/* Tie */}
          <path
            fill={cutout}
            d="m216.936,77.105c-0.747-0.814-1.84-1.224-2.946-1.224h-8.245c-1.105,0-2.198,0.41-2.946,1.224-1.157,1.261-1.325,3.082-0.504,4.505l4.407,6.644-2.063,17.405 4.063,10.808c0.396,1.087 1.933,1.087 2.33,0l4.063-10.808-2.063-17.405 4.407-6.644c0.822-1.423 0.654-3.244-0.503-4.505z"
          />
        </g>
      )}
    </DuotoneSvg>
  );
}

/** Log sheet — outline plus accent search mark */
export function LogsCenterIcon({ active, className }: NavIconProps) {
  return (
    <DuotoneSvg active={active} className={className}>
      {({ primary, accent, cutout }) => (
        <>
          <path
            d="M7 3.5h7.4L18.5 7.7V19.5A2 2 0 0 1 16.5 21.5H7A2 2 0 0 1 5 19.5v-14A2 2 0 0 1 7 3.5Z"
            stroke={primary}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M14.4 3.5V7.7H18.5" stroke={primary} strokeWidth="1.75" strokeLinejoin="round" />
          <path
            d="M8 11h6.2M8 14h4.4"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity={0.55}
          />
          <circle cx="16.2" cy="16.6" r="3.05" fill={cutout} stroke={accent} strokeWidth="1.75" />
          <path
            d="M18.45 18.85 21.15 21.55"
            stroke={accent}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </>
      )}
    </DuotoneSvg>
  );
}

export type NavIconId =
  | "dashboard"
  | "itsm"
  | "daily-operation"
  | "safety"
  | "sparepart"
  | "organization"
  | "report"
  | "training"
  | "settings"
  | "user-management"
  | "logs-center";

const iconMap: Record<NavIconId, (props: NavIconProps) => ReactElement> = {
  dashboard: OverviewIcon,
  itsm: ItsmIcon,
  "daily-operation": DailyOperationIcon,
  safety: SafetyIcon,
  sparepart: SparepartIcon,
  organization: OrganizationIcon,
  report: ReportIcon,
  training: TrainingIcon,
  settings: SettingsIcon,
  "user-management": UserManagementIcon,
  "logs-center": LogsCenterIcon,
};

export function NavIcon({ id, active, className }: NavIconProps & { id: NavIconId }) {
  const Icon = iconMap[id];
  return <Icon active={active} className={className} />;
}
