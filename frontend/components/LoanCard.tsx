"use client";

import Link from "next/link";

import { LevelChip, LowDataChip, type Level } from "@/components/LevelChips";
import type { WaitingLoan } from "@/components/NudgeSheet";
import { Track30 } from "@/components/Track30";
import { useLang } from "@/lib/i18n";
import { businessLabel, formatRupees } from "@/lib/strings";

export type Reason = { key: string; points: number; text_en: string; text_hi: string };

export type LoanCardData = {
  rank: number;
  loan_id: string;
  business_name: string;
  business_type: string;
  outstanding: number;
  emi: number;
  address: string;
  pincode: string;
  dpd: number;
  level: Level;
  low_confidence: boolean;
  card_reason: Reason | null;
  pinned: boolean;
  pin_reason: string | null;
  urgent_waiting: WaitingLoan[];
};

export function LoanCard({ loan, onLog }: { loan: LoanCardData; onLog: () => void }) {
  const { t, lang } = useLang();
  const reason = loan.card_reason ? (lang === "hi" ? loan.card_reason.text_hi : loan.card_reason.text_en) : "";
  const href = `/loan/${encodeURIComponent(loan.loan_id)}`;
  return (
    <div className="card">
      <Link href={href} className="block p-4 pb-3 active:bg-bg">
        <div className="flex items-start gap-3">
          <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-accent/10 text-sm font-semibold text-accent">
            {loan.rank}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium leading-snug">{businessLabel(loan.business_name, loan.business_type, lang)}</p>
              <div className="shrink-0 text-right">
                <p className="font-semibold">{formatRupees(loan.outstanding)}</p>
                <p className="text-xs text-muted">{t("emiLine", { amount: formatRupees(loan.emi) })}</p>
              </div>
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {loan.loan_id} · {reason}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              <LevelChip level={loan.level} />
              {loan.low_confidence && <LowDataChip />}
            </div>
            {loan.pinned && (
              <p className="mt-2 rounded-lg bg-accent/10 px-2 py-1 text-xs text-accent">
                <span className="font-medium">{t("pinnedByManager")}</span>
                {loan.pin_reason && ` · ${loan.pin_reason}`}
              </p>
            )}
          </div>
        </div>
        <div className="mt-3">
          <Track30 dpd={loan.dpd} />
        </div>
      </Link>
      <div className="border-t border-line px-4 py-2">
        <button type="button" onClick={onLog} className="flex min-h-12 w-full items-center justify-center rounded-xl text-sm font-medium text-accent">
          {t("logOutcome")}
        </button>
      </div>
    </div>
  );
}
