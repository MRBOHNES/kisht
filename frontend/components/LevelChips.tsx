"use client";

import { useLang } from "@/lib/i18n";
import type { StringKey } from "@/lib/strings";

export type Level = "high" | "medium" | "low";

const LEVELS: Record<Level, { label: StringKey; tone: string }> = {
  high: { label: "levelHigh", tone: "bg-red-bg text-red" },
  medium: { label: "levelMedium", tone: "bg-amber-bg text-amber" },
  low: { label: "levelLow", tone: "bg-green-bg text-green" },
};

export function LevelChip({ level }: { level: Level }) {
  const { t } = useLang();
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${LEVELS[level].tone}`}>{t(LEVELS[level].label)}</span>;
}

export function LowDataChip() {
  const { t } = useLang();
  return <span className="rounded-full bg-amber-bg px-2 py-0.5 text-xs font-medium text-amber">{t("lowConfidence")}</span>;
}
