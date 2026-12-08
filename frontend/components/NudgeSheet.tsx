"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Reason } from "@/components/LoanCard";
import { useLang } from "@/lib/i18n";
import type { SkipReason } from "@/lib/nudge";
import { businessLabel, type StringKey } from "@/lib/strings";

export type WaitingLoan = { loan_id: string; rank: number; business_name: string; business_type: string; card_reason: Reason | null };

const SKIP_REASONS: { value: SkipReason; label: StringKey }[] = [
  { value: "nearby", label: "skipNearby" },
  { value: "client_called", label: "skipClientCalled" },
  { value: "manager_asked", label: "skipManagerAsked" },
  { value: "other", label: "skipOther" },
];

/** Advisory only: the officer can always continue. */
export function NudgeSheet({ waiting, onContinue, onClose }: {
  waiting: WaitingLoan[];
  onContinue: (reason: SkipReason | null) => void;
  onClose: () => void;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<SkipReason | null>(null);

  return (
    <div className="fixed inset-0 z-30 bg-ink/40" role="dialog" aria-modal="true" aria-label={t("nudgeTitle")} onClick={onClose}>
      <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-bg" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto w-full max-w-[420px] p-4">
          <h2 className="font-semibold">{t("nudgeTitle")}</h2>
          <p className="text-sm text-muted">{t("nudgeBody")}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {waiting.map((w) => (
              <li key={w.loan_id}>
                <Link href={`/loan/${encodeURIComponent(w.loan_id)}`} className="card flex items-center gap-3 p-3">
                  <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-red-bg text-sm font-semibold text-red">{w.rank}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{businessLabel(w.business_name, w.business_type, lang)}</span>
                    <span className="block text-xs text-muted">
                      {w.loan_id}
                      {w.card_reason && ` · ${lang === "hi" ? w.card_reason.text_hi : w.card_reason.text_en}`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {asking ? (
            <div className="mt-4">
              <p className="text-sm font-medium">{t("skipQuestion")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SKIP_REASONS.map((r) => (
                  <button
                    key={r.value} type="button" aria-pressed={reason === r.value}
                    onClick={() => setReason(reason === r.value ? null : r.value)}
                    className={`min-h-12 rounded-full border px-4 text-sm ${reason === r.value ? "border-accent bg-accent text-white" : "border-line bg-card"}`}
                  >
                    {t(r.label)}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => onContinue(reason)} className="mt-3 min-h-12 w-full rounded-xl bg-accent font-medium text-white">
                {t("continue")}
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button" onClick={() => router.push(`/loan/${encodeURIComponent(waiting[0].loan_id)}`)}
                className="min-h-12 rounded-xl bg-accent font-medium text-white"
              >
                {t("goToThem")}
              </button>
              <button type="button" onClick={() => setAsking(true)} className="min-h-12 rounded-xl border border-line bg-card font-medium">
                {t("continueAnyway")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
