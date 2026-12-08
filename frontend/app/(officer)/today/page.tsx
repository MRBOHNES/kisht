"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BottomTabs } from "@/components/BottomTabs";
import { LangToggle } from "@/components/LangToggle";
import { LoanCard, type LoanCardData } from "@/components/LoanCard";
import { NudgeSheet } from "@/components/NudgeSheet";
import { SheetBody } from "@/components/OutcomeSheet";
import { PendingBanner } from "@/components/PendingBanner";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { StatusChips } from "@/components/StatusChips";
import { api, clearReadCache, useApi } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { markNudgeShown, nudgeShownToday, setSkipReason } from "@/lib/nudge";
import { formatRupees, formatTime } from "@/lib/strings";

type TodayData = {
  officer_name: string;
  kpis: { list_count: number; promises_today: number; collected_today: number };
  loans: LoanCardData[];
};

export default function TodayPage() {
  const { t, lang } = useLang();
  const router = useRouter();
  const { data, error, loading, reload, savedAt } = useApi<TodayData>("/officer/today", true);
  // the sheet opens over the list, so logging works offline without loading another page
  const [logging, setLogging] = useState<LoanCardData | null>(null);
  const [nudging, setNudging] = useState<LoanCardData | null>(null);

  // advisory: at most once per loan per day; the officer can always continue
  function startLog(loan: LoanCardData) {
    if (loan.urgent_waiting.length === 0 || nudgeShownToday(loan.loan_id)) return setLogging(loan);
    markNudgeShown(loan.loan_id);
    setNudging(loan);
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    clearReadCache();
    router.replace("/login");
  }

  return (
    <main className="pt-4 pb-20">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">
          {data ? t("greeting", { name: data.officer_name.split(" ")[0] }) : " "}
        </h1>
        <div className="flex gap-2">
          <LangToggle />
          <button type="button" onClick={signOut} className="min-h-12 px-2 text-sm text-muted">
            {t("signOut")}
          </button>
        </div>
      </header>
      <div className="mt-2">
        <StatusChips />
      </div>
      <PendingBanner />
      {savedAt && !loading && (
        <p className="mt-2 rounded-xl bg-amber-bg p-3 text-sm text-amber">{t("offlineCached", { time: formatTime(savedAt, lang) })}</p>
      )}

      {loading && <TodaySkeleton />}
      {error !== undefined && !loading && (
        <div className="mt-6">
          <ErrorState message={t("errLoad")} onRetry={reload} />
        </div>
      )}
      {data && !loading && (
        <>
          <section className="mt-4 grid grid-cols-3 gap-2">
            <Kpi label={t("kpiList")} value={String(data.kpis.list_count)} />
            <Kpi label={t("kpiPromises")} value={String(data.kpis.promises_today)} />
            <Kpi label={t("kpiCollected")} value={formatRupees(data.kpis.collected_today)} />
          </section>
          <h2 className="mt-6 mb-2 font-semibold">{t("listTitle")}</h2>
          {data.loans.length === 0 ? (
            <EmptyState message={t("emptyList")} />
          ) : (
            <ol className="flex flex-col gap-3">
              {data.loans.map((loan) => (
                <li key={loan.loan_id}>
                  <LoanCard loan={loan} onLog={() => startLog(loan)} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      <BottomTabs />
      {nudging && (
        <NudgeSheet
          waiting={nudging.urgent_waiting}
          onClose={() => setNudging(null)}
          onContinue={(reason) => {
            setSkipReason(nudging.loan_id, reason);
            setLogging(nudging);
            setNudging(null);
          }}
        />
      )}
      {logging && (
        <div className="fixed inset-0 z-20 bg-ink/40" role="dialog" aria-modal="true" aria-label={t("logOutcome")}>
          <div className="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-2xl bg-bg">
            <div className="mx-auto w-full max-w-[420px] px-4 pb-6">
              <div className="flex justify-end">
                <button type="button" onClick={() => setLogging(null)} className="min-h-12 px-3 text-sm font-medium text-accent">
                  {t("close")}
                </button>
              </div>
              <SheetBody
                loan={logging}
                onDone={() => {
                  setLogging(null);
                  reload();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-3">
      <p className="text-xs leading-tight text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="mt-4">
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <div className="mt-6 flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </div>
  );
}
