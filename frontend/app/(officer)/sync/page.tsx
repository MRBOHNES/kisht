"use client";

import { useState, useSyncExternalStore } from "react";

import { BottomTabs } from "@/components/BottomTabs";
import { LangToggle } from "@/components/LangToggle";
import { istToday } from "@/lib/dates";
import { useOnline } from "@/lib/hooks";
import { useLang } from "@/lib/i18n";
import { deleteItem, syncOutbox, useOutbox, type OutboxItem } from "@/lib/outbox";
import { businessLabel, formatRupees, formatTime, rejectionReason, type StringKey } from "@/lib/strings";

const KIND_LABEL: Record<OutboxItem["kind"], StringKey> = {
  paid: "kindPaid",
  promise: "kindPromise",
  not_reachable: "kindNotReachable",
  dispute: "kindDispute",
};

function subscribeOutbox(callback: () => void) {
  window.addEventListener("kisht-outbox-changed", callback);
  return () => window.removeEventListener("kisht-outbox-changed", callback);
}

function istDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// computed on the phone so a waiting item shows the flag before the server confirms it
function outsideHours(iso: string) {
  const hour = Number(new Date(iso).toLocaleString("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }));
  return hour < 8 || hour >= 19;
}

export default function SyncPage() {
  const { t, lang } = useLang();
  const online = useOnline();
  const items = useOutbox();
  const lastSync = useSyncExternalStore(subscribeOutbox, () => window.localStorage.getItem("kisht.lastSync"), () => null);
  const [syncing, setSyncing] = useState(false);

  // read in the browser only; the page is prerendered without a clock
  const today = useSyncExternalStore(subscribeOutbox, istToday, () => "");
  // one list: everything logged today, plus anything older that has not gone through yet
  const rows = items.filter((i) => istDay(i.logged_at_device) === today || i.state !== "sent");
  const waiting = items.filter((i) => i.state === "pending").length;

  async function syncNow() {
    setSyncing(true);
    await syncOutbox().catch(() => undefined);
    setSyncing(false);
  }

  const primary = !online
    ? t("offlineWillSync")
    : syncing
      ? t("syncing")
      : waiting > 0
        ? t("syncNowCount", { n: waiting })
        : t("allSynced");

  return (
    <main className="pt-4 pb-20">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">{t("syncTitle")}</h1>
        <LangToggle />
      </header>

      <button
        type="button"
        onClick={syncNow}
        disabled={!online || syncing || waiting === 0}
        className={`mt-4 min-h-12 w-full rounded-xl px-4 font-medium ${
          !online ? "bg-amber-bg text-amber" : waiting > 0 ? "bg-accent text-white" : "bg-green-bg text-green"
        }`}
      >
        {primary}
      </button>
      {lastSync && <p className="mt-2 text-xs text-muted">{t("lastSync", { time: formatTime(lastSync, lang) })}</p>}

      <h2 className="mt-5 mb-2 font-semibold">
        {t("todayLogged")} ({rows.length})
      </h2>
      {rows.length === 0 ? (
        <p className="card p-4 text-sm text-muted">{t("emptyToday")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((item) => (
            <li key={item.id} className="card p-3">
              <div className="flex justify-between gap-2">
                <p className="text-sm font-medium">{businessLabel(item.business_name, item.business_type, lang)}</p>
                {item.amount !== null && <p className="shrink-0 text-sm font-semibold">{formatRupees(item.amount)}</p>}
              </div>
              <p className="text-xs text-muted">
                {item.loan_id} · {t(KIND_LABEL[item.kind])} · {formatTime(item.logged_at_device, lang)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Status item={item} online={online} syncing={syncing} onSync={syncNow} />
                {(item.out_of_window ?? outsideHours(item.logged_at_device)) && (
                  <span className="rounded-full bg-amber-bg px-2 py-0.5 text-xs text-amber">{t("outsideHoursFlag")}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <BottomTabs />
    </main>
  );
}

function Status({ item, online, syncing, onSync }: { item: OutboxItem; online: boolean; syncing: boolean; onSync: () => void }) {
  const { t } = useLang();
  if (item.state === "sent") return <span className="rounded-full bg-green-bg px-2 py-0.5 text-xs font-medium text-green">{t("statusSynced")}</span>;
  if (item.state === "rejected") {
    return (
      <>
        <span className="rounded-full bg-red-bg px-2 py-0.5 text-xs text-red">
          {t("statusRejected", { reason: t(rejectionReason(item.error_code)) })}
        </span>
        <button type="button" onClick={() => deleteItem(item.id)} className="min-h-12 px-2 text-sm text-accent">
          {t("dismiss")}
        </button>
      </>
    );
  }
  return (
    <>
      <span className="rounded-full bg-amber-bg px-2 py-0.5 text-xs font-medium text-amber">{t("statusWaiting")}</span>
      <button
        type="button" onClick={onSync} disabled={!online || syncing}
        className="min-h-12 rounded-xl border border-line px-3 text-sm font-medium text-accent disabled:opacity-40"
      >
        {t("syncNow")}
      </button>
    </>
  );
}
