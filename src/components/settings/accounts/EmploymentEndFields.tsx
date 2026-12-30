"use client";

import type { Dict } from "@/lib/i18n";
import { STATUS_REASONS, STATUS_REASON_LABELS } from "@/lib/organization/employmentEnd";
import { accountsInputCls as inputCls, accountsLabelCls as labelCls } from "./accountsTypes";

type Props = {
  t: Dict;
  lang: "en" | "cn";
  idPrefix: string;
  endDate: string;
  reason: string;
  disabled?: boolean;
  onChange: (patch: { endDate?: string; reason?: string }) => void;
};

export function EmploymentEndFields({
  t,
  lang,
  idPrefix,
  endDate,
  reason,
  disabled,
  onChange,
}: Props) {
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-end-date`}>
          {t.settings.attendanceEndDate}
          <span className="text-rose-500"> *</span>
        </label>
        <input
          id={`${idPrefix}-end-date`}
          type="date"
          className={inputCls}
          value={endDate}
          disabled={disabled}
          onChange={(e) => onChange({ endDate: e.target.value })}
        />
      </div>
      <div>
        <label className={labelCls} htmlFor={`${idPrefix}-reason`}>
          {t.settings.statusReason}
          <span className="text-rose-500"> *</span>
        </label>
        <select
          id={`${idPrefix}-reason`}
          className={`${inputCls} cursor-pointer disabled:cursor-not-allowed`}
          value={reason}
          disabled={disabled}
          onChange={(e) => onChange({ reason: e.target.value })}
        >
          <option value="">{t.settings.selectReason}</option>
          {STATUS_REASONS.map((code) => (
            <option key={code} value={code}>
              {STATUS_REASON_LABELS[code][lang]}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[11px] text-text-dim sm:col-span-2">{t.settings.attendanceEndHint}</p>
    </div>
  );
}
