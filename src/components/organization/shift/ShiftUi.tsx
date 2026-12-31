"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";

export type ShiftLanguage = "en" | "cn";
export type ShiftKind = "D" | "N" | "1" | "4" | "OFF";

export function tr(language: ShiftLanguage, en: string, cn: string) {
  return language === "cn" ? cn : en;
}

const buttonBase =
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-45";

export const primaryButton = `${buttonBase} bg-accent text-white hover:opacity-90`;
export const secondaryButton = `${buttonBase} border border-border bg-surface text-text hover:bg-surface-hover`;
export const ghostButton = `${buttonBase} text-text-muted hover:bg-surface-hover hover:text-text`;
export const rowButton =
  "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-45";
export const fieldClass =
  "h-9 rounded-lg border border-border bg-surface px-3 text-[13px] text-text outline-none transition-colors placeholder:text-text-dim focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:opacity-60";
export const thClass = "px-4 py-2.5 text-left text-xs font-semibold text-text-muted";
export const tdClass = "px-4 py-3 text-[13px] text-text";

const KIND_TONE: Record<ShiftKind, { chip: string; dot: string }> = {
  D: {
    chip: "bg-sky-100 text-sky-800 [[data-theme=dark]_&]:bg-sky-500/15 [[data-theme=dark]_&]:text-sky-300",
    dot: "bg-sky-500",
  },
  N: {
    chip: "bg-violet-100 text-violet-800 [[data-theme=dark]_&]:bg-violet-500/20 [[data-theme=dark]_&]:text-violet-300",
    dot: "bg-violet-500",
  },
  "1": {
    chip: "bg-emerald-100 text-emerald-800 [[data-theme=dark]_&]:bg-emerald-500/15 [[data-theme=dark]_&]:text-emerald-300",
    dot: "bg-emerald-500",
  },
  "4": {
    chip: "bg-amber-100 text-amber-800 [[data-theme=dark]_&]:bg-amber-500/15 [[data-theme=dark]_&]:text-amber-300",
    dot: "bg-amber-500",
  },
  OFF: {
    chip: "border border-dashed border-red-700/80 text-red-700 [[data-theme=dark]_&]:border-red-400/90 [[data-theme=dark]_&]:text-red-200",
    dot: "bg-red-600 [[data-theme=dark]_&]:bg-red-400",
  },
};

export function shiftKind(code: string | null | undefined): ShiftKind | null {
  switch (code) {
    case "D":
    case "D/S":
      return "D";
    case "N":
    case "N/S":
      return "N";
    case "1":
      return "1";
    case "4":
    case "4S":
      return "4";
    case "OFF":
      return "OFF";
    default:
      return null;
  }
}

export function shiftLabel(kind: ShiftKind, language: ShiftLanguage) {
  switch (kind) {
    case "D":
      return tr(language, "Day", "白班");
    case "N":
      return tr(language, "Night", "夜班");
    case "1":
      return tr(language, "8h", "8小时");
    case "4":
      return tr(language, "4h", "4小时");
    default:
      return tr(language, "OFF", "休息");
  }
}

export function shiftToneClass(kind: ShiftKind) {
  return KIND_TONE[kind].chip;
}

export function ShiftDot({ kind }: { kind: ShiftKind }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full ${KIND_TONE[kind].dot}`} />;
}

export function ShiftChip({
  kind,
  language,
  label,
  title,
  className = "",
}: {
  kind: ShiftKind;
  language: ShiftLanguage;
  label?: string;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex h-6 min-w-10 items-center justify-center whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold ${KIND_TONE[kind].chip} ${className}`}
    >
      {label ?? shiftLabel(kind, language)}
    </span>
  );
}

export function ShiftPanel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-border bg-surface ${className}`}>{children}</section>;
}

export function SectionHeader({
  title,
  description,
  actions,
  className = "",
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-text">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function MonthNav({
  label,
  language,
  onPrev,
  onNext,
  onToday,
  disabled,
  thisMonthVariant = "ghost",
}: {
  label: string;
  language: ShiftLanguage;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  disabled?: boolean;
  thisMonthVariant?: "ghost" | "secondary";
}) {
  const arrow =
    "inline-flex h-full w-9 cursor-pointer items-center justify-center text-text-muted transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-45";
  return (
    <div className="flex items-center gap-1.5">
      <div className="inline-flex h-9 items-center overflow-hidden rounded-lg border border-border bg-surface">
        <button type="button" onClick={onPrev} disabled={disabled} aria-label={tr(language, "Previous month", "上个月")} className={arrow}>
          <ChevronLeft size={16} />
        </button>
        <span className="min-w-36 px-2 text-center text-[13px] font-semibold text-text" aria-live="polite">
          {label}
        </span>
        <button type="button" onClick={onNext} disabled={disabled} aria-label={tr(language, "Next month", "下个月")} className={arrow}>
          <ChevronRight size={16} />
        </button>
      </div>
      <button
        type="button"
        onClick={onToday}
        disabled={disabled}
        className={thisMonthVariant === "secondary" ? secondaryButton : ghostButton}
      >
        {tr(language, "This month", "本月")}
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-border bg-surface-hover p-0.5">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            className={`h-7 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60 ${
              active ? "bg-surface text-accent shadow-sm" : "text-text-muted hover:text-text"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export type MenuItem = {
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  onSelect?: () => void;
  href?: string;
};

export function ActionMenu({
  items,
  label,
  trigger,
  disabled,
}: {
  items: MenuItem[];
  label: string;
  trigger?: React.ReactNode;
  disabled?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top?: number; bottom?: number; right: number } | null>(null);

  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [position]);

  function toggle() {
    if (position || !buttonRef.current) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    const needed = items.length * 36 + 16;
    setPosition(
      rect.bottom + needed > window.innerHeight
        ? { bottom: window.innerHeight - rect.top + 4, right }
        : { top: rect.bottom + 4, right },
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={trigger ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={Boolean(position)}
        disabled={disabled}
        onClick={toggle}
        className={trigger ? secondaryButton : `${rowButton.replace("px-2.5", "")} w-8`}
      >
        {trigger ?? <MoreHorizontal size={16} />}
      </button>
      {position
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              style={position}
              className="fixed z-[900] min-w-48 rounded-lg border border-border bg-surface p-1 shadow-lg"
            >
              {items.map((item) => {
                const className = `flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[13px] font-medium outline-none hover:bg-surface-hover focus-visible:bg-surface-hover ${
                  item.danger ? "text-danger" : "text-text"
                }`;
                const content = (
                  <>
                    {item.icon}
                    {item.label}
                  </>
                );
                return item.href ? (
                  <a key={item.label} role="menuitem" href={item.href} className={className} onClick={() => setPosition(null)}>
                    {content}
                  </a>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    className={className}
                    onClick={() => {
                      setPosition(null);
                      item.onSelect?.();
                    }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
