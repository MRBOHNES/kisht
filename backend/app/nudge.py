"""Advisory nudge: before working a loan, are higher-ranked urgent loans still untouched today?"""
from dataclasses import dataclass

NUDGE_LIMIT = 2


@dataclass(frozen=True)
class ListedLoan:
    loan_id: str
    level: str
    touched_today: bool


def urgent_waiting(ranked: list[ListedLoan], loan_id: str) -> list[str]:
    """High-priority loans ranked above `loan_id` with no outcome or call attempt today, best first.

    A loan not in today's list (paused, cured, someone else's) has every listed loan above it.
    """
    ids = [r.loan_id for r in ranked]
    above = ranked[: ids.index(loan_id)] if loan_id in ids else ranked
    return [r.loan_id for r in above if r.level == "high" and not r.touched_today][:NUDGE_LIMIT]
