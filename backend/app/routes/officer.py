from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.clock import current_time, ist_date, ist_day_start, today_ist
from app.db import get_session
from app.deps import require_role
from app.models import Borrower, Loan, LoanStatus, Outcome, OutcomeKind, Promise, PromiseStatus, Role, User
from app.promises import mark_broken
from app.scoring import SCORING
from app.today import RankedLoan, card_reason, ranked_today, waiting_before

router = APIRouter(prefix="/officer", tags=["officer"])


@router.get("/today")
async def today_list(
    session: AsyncSession = Depends(get_session),
    officer: User = Depends(require_role(Role.field_officer)),
):
    today = today_ist()
    ranked = await ranked_today(session, officer.id, today)
    promises_today = await session.scalar(
        select(func.count()).select_from(Promise).join(Loan, Loan.id == Promise.loan_id).where(
            Loan.officer_id == officer.id, Loan.status == LoanStatus.active,
            Promise.status == PromiseStatus.open, Promise.promised_date == today)
    )
    collected_today = await session.scalar(
        select(func.coalesce(func.sum(Outcome.amount), 0)).where(
            Outcome.officer_id == officer.id, Outcome.kind == OutcomeKind.paid,
            Outcome.logged_at_device >= ist_day_start(today))
    )
    return {
        "officer_name": officer.name,
        "date": today.isoformat(),
        "kpis": {"list_count": len(ranked), "promises_today": promises_today, "collected_today": float(collected_today)},
        "loans": [loan_card(r, ranked) for r in ranked],
    }


def loan_card(r: RankedLoan, ranked: list[RankedLoan]) -> dict:
    # the numeric score stays server-side for officers; they see a level, a rank and the reasons
    return {
        "rank": r.rank,
        "loan_id": r.loan.id,
        "business_name": r.borrower.business_name,
        "business_type": r.borrower.business_type,
        "outstanding": float(r.loan.outstanding),
        # emi and address let the phone open the outcome sheet from this list while offline
        "emi": float(r.loan.emi),
        "address": r.borrower.address,
        "pincode": r.borrower.pincode,
        "dpd": r.loan.dpd,
        "level": r.score.level,
        "self_cure": r.score.self_cure,
        "low_confidence": r.score.low_confidence,
        "card_reason": card_reason(r.score),
        "pinned": r.pin_reason is not None,
        "pin_reason": r.pin_reason,
        "touched_today": r.touched_today,
        "urgent_waiting": waiting_before(ranked, r.loan.id),
    }

KEPT_RATE_DAYS = 30


@router.get("/promises")
async def promises(
    session: AsyncSession = Depends(get_session),
    officer: User = Depends(require_role(Role.field_officer)),
    now: datetime = Depends(current_time),
):
    today = ist_date(now)
    loan_ids = list((await session.scalars(select(Loan.id).where(Loan.officer_id == officer.id))).all())
    await mark_broken(session, today, loan_ids)
    await session.commit()

    since = today - timedelta(days=SCORING["broken_promises"]["window_days"])
    rows = (await session.execute(
        select(Promise, Borrower).join(Loan, Loan.id == Promise.loan_id).join(Borrower, Borrower.id == Loan.borrower_id)
        .where(Loan.officer_id == officer.id, Promise.promised_date >= since)
        .order_by(Promise.promised_date, Promise.id)
    )).all()

    def pick(keep):
        return [promise_card(p, b) for p, b in rows if keep(p)]

    return {
        "date": today.isoformat(),
        "kept_rate": kept_rate([p for p, _ in rows], today - timedelta(days=KEPT_RATE_DAYS - 1), today),
        "kept_rate_weeks": [
            kept_rate([p for p, _ in rows], today - timedelta(days=7 * w + 6), today - timedelta(days=7 * w))
            for w in (3, 2, 1, 0)
        ],
        "today": pick(lambda p: p.status == PromiseStatus.open and p.promised_date == today),
        "not_kept": list(reversed(pick(lambda p: p.status == PromiseStatus.broken))),
        "upcoming": pick(lambda p: p.status == PromiseStatus.open and p.promised_date > today),
    }


def kept_rate(promises: list[Promise], start, end) -> float | None:
    """Share of promises falling due in [start, end] that were kept; None when none were due."""
    done = [p for p in promises if start <= p.promised_date <= end and p.status != PromiseStatus.open]
    return round(sum(p.status == PromiseStatus.kept for p in done) / len(done), 2) if done else None


def promise_card(p: Promise, borrower: Borrower) -> dict:
    return {
        "id": p.id, "loan_id": p.loan_id, "business_name": borrower.business_name,
        "business_type": borrower.business_type, "amount": float(p.amount),
        "promised_date": p.promised_date.isoformat(), "status": p.status.value,
    }
