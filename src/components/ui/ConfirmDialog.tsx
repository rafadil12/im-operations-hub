"use client";

import type { ReactNode } from "react";
import { Modal } from "./Modal";
import { useLang } from "@/lib/i18n";

type Props = {
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
  confirmLabel?: string;
  /** Delete dialogs stay red. Use accent for add or assign. */
  confirmTone?: "danger" | "accent";
  confirmDisabled?: boolean;
  /** Extra inputs shown under the message. */
  children?: ReactNode;
};

export function ConfirmDialog({
  title,
  message,
  onCancel,
  onConfirm,
  busy,
  confirmLabel,
  confirmTone = "danger",
  confirmDisabled,
  children,
}: Props) {
  const { t } = useLang();
  const label = confirmLabel ?? t.common.delete;
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-hover hover:text-text"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={[
              "rounded-md px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60",
              confirmTone === "accent" ? "bg-accent" : "bg-danger",
            ].join(" ")}
          >
            {busy ? t.common.loading : label}
          </button>
        </>
      }
    >
      <p className="text-sm text-text-muted">{message}</p>
      {children}
    </Modal>
  );
}
