"use client";

import { useLang } from "@/lib/i18n";

// Public demo accounts, seeded with sample data only. Every seeded user shares this password.
const DEMO_PASSWORD = "KishtDemo_Indore26";
const ACCOUNTS = [
  { label: "demoOfficer", email: "officer@demo.in" },
  { label: "demoManager", email: "manager@demo.in" },
] as const;

export function DemoLogins({ onPick }: { onPick: (email: string, password: string) => void }) {
  const { t } = useLang();
  return (
    <div className="rounded-xl bg-amber-bg p-3 text-xs text-amber">
      <p className="font-semibold">{t("demoTitle")}</p>
      <ul className="mt-2 space-y-1">
        {ACCOUNTS.map((a) => (
          <li key={a.email} className="flex items-center justify-between gap-2">
            <span>
              {t(a.label)}: <span className="font-mono select-all">{a.email}</span>
            </span>
            <button
              type="button" onClick={() => onPick(a.email, DEMO_PASSWORD)}
              className="min-h-9 rounded-lg px-3 font-medium underline"
            >
              {t("demoUse")}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2">
        {t("demoPassword")}: <span className="font-mono select-all">{DEMO_PASSWORD}</span>
      </p>
    </div>
  );
}
