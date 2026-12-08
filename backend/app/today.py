"""An officer's ranked list for today: score order, with manager pins first."""
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select, union
from sqlalchemy.ext.asyncio import AsyncSession

from app.clock import ist_day_start
from app.loan_facts import load_facts
from app.models import Borrower, ContactAttempt, Loan, LoanStatus, Outcome, PriorityOverride
from app.nudge import ListedLoan, urgent_waiting
from app.scoring import LoanScore, priority_list


@dataclass
class RankedLoan:
    rank: int
    loan: Loan
    borrower: Borrower
    score: LoanScore
    pin_reason: str | None
    touched_today: bool


async def ranked_today(session: AsyncSession, officer_id: int, today: date) -> list[RankedLoan]:
    rows = (await session.execute(
        select(Loan, Borrower).join(Borrower, Borrower.id == Loan.borrower_id)
        .where(Loan.officer_id == officer_id, Loan.status == LoanStatus.active)
    )).all()
    loans = {loan.id: (loan, borrower) for loan, borrower in rows}
    facts = await load_facts(session, [loan for loan, _ in rows], today)
    # a manager's pin puts the loan first; a pin made for a previous officer no longer applies
    pins = dict((await session.execute(
        select(PriorityOverride.loan_id, PriorityOverride.reason)
        .where(PriorityOverride.officer_id == officer_id, PriorityOverride.loan_id.in_(list(loans)))
        .order_by(PriorityOverride.created_at)
    )).all())
    start = ist_day_start(today)
    touched = set((await session.scalars(union(
        select(Outcome.loan_id).where(Outcome.loan_id.in_(list(loans)), Outcome.logged_at_device >= start),
        select(ContactAttempt.loan_id).where(ContactAttempt.loan_id.in_(list(loans)), ContactAttempt.at >= start),
    ))).all())

    scores = priority_list(list(facts.values()), today)
    scores = [s for s in scores if s.loan_id in pins] + [s for s in scores if s.loan_id not in pins]
    return [
        RankedLoan(rank, *loans[s.loan_id], s, pins.get(s.loan_id), s.loan_id in touched)
        for rank, s in enumerate(scores, start=1)
    ]


def card_reason(score: LoanScore) -> dict | None:
    """The card already shows days overdue on its 30-day bar, so it leads with the next reason."""
    others = [r for r in score.reasons if r.key != "roll_risk"]
    reason = others[0] if others else (score.reasons[0] if score.reasons else None)
    return reason.__dict__ if reason else None


def waiting_before(ranked: list[RankedLoan], loan_id: str) -> list[dict]:
    listed = [ListedLoan(r.loan.id, r.score.level, r.touched_today) for r in ranked]
    by_id = {r.loan.id: r for r in ranked}
    return [
        {"loan_id": i, "rank": by_id[i].rank, "business_name": by_id[i].borrower.business_name,
         "business_type": by_id[i].borrower.business_type, "card_reason": card_reason(by_id[i].score)}
        for i in urgent_waiting(listed, loan_id)
    ]
