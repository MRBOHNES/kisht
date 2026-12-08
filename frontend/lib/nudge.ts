import { istToday } from "./dates";

// Both values live for the day only; keys carry the date.
const shownKey = (loanId: string) => `kisht.nudge.${istToday()}.${loanId}`;
const skipKey = (loanId: string) => `kisht.skip.${istToday()}.${loanId}`;

export type SkipReason = "nearby" | "client_called" | "manager_asked" | "other";

export function nudgeShownToday(loanId: string): boolean {
  return window.localStorage.getItem(shownKey(loanId)) !== null;
}

export function markNudgeShown(loanId: string) {
  window.localStorage.setItem(shownKey(loanId), "1");
}

export function setSkipReason(loanId: string, reason: SkipReason | null) {
  if (reason) window.localStorage.setItem(skipKey(loanId), reason);
}

/** The reason picked when the officer went ahead anyway; saved with the next outcome on that loan today. */
export function skipReasonFor(loanId: string): SkipReason | null {
  return window.localStorage.getItem(skipKey(loanId)) as SkipReason | null;
}
