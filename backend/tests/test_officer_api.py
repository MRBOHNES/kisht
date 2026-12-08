import uuid
from decimal import Decimal

import pytest

from app.clock import today_ist
from app.models import ContactAttempt, ContactType, LoanStatus, Outcome, OutcomeKind, Promise, PromiseStatus
from tests.world import PASSWORD, add, add_loan, at_today, reset_world


@pytest.fixture(autouse=True)
async def world():
    return await reset_world()


async def login(client, email):
    await client.post("/auth/login", json={"email": email, "password": PASSWORD})
    return client


async def test_today_lists_only_own_active_loans_by_priority(client, world):
    await add_loan("LN-1", world["asha"], dpd=5)
    await add_loan("LN-2", world["asha"], dpd=28)
    await add_loan("LN-3", world["bala"], dpd=29)
    await add_loan("LN-4", world["asha"], dpd=29, status=LoanStatus.paused_dispute)
    await add_loan("LN-5", world["asha"], dpd=29, status=LoanStatus.cured)
    body = (await (await login(client, "asha@t.in")).get("/officer/today")).json()
    assert [(c["rank"], c["loan_id"]) for c in body["loans"]] == [(1, "LN-2"), (2, "LN-1")]
    assert body["loans"][0]["card_reason"]["text_hi"]
    assert body["kpis"]["list_count"] == 2
    # enough to log an outcome offline from the cached list
    assert {"emi", "address", "pincode"} <= body["loans"][0].keys()


async def test_today_is_for_officers_only(client):
    await login(client, "manager@t.in")
    assert (await client.get("/officer/today")).status_code == 403


async def test_today_requires_login(client):
    assert (await client.get("/officer/today")).status_code == 401


async def test_kpis_count_promises_due_today_and_cash_collected_today(client, world):
    await add_loan("LN-1", world["asha"])
    await add(
        Promise(loan_id="LN-1", officer_id=world["asha"], amount=5000, promised_date=today_ist(),
                status=PromiseStatus.open),
        Outcome(id=uuid.uuid4(), loan_id="LN-1", officer_id=world["asha"], kind=OutcomeKind.paid,
                amount=Decimal(7500), logged_at_device=at_today(10)),
    )
    kpis = (await (await login(client, "asha@t.in")).get("/officer/today")).json()["kpis"]
    assert kpis["promises_today"] == 1 and kpis["collected_today"] == 7500


async def test_not_reachable_logs_raise_the_score(client, world):
    await add_loan("LN-1", world["asha"], dpd=12, paid_days_ago=3)
    await login(client, "asha@t.in")
    await add(*[Outcome(id=uuid.uuid4(), loan_id="LN-1", officer_id=world["asha"],
                        kind=OutcomeKind.not_reachable, logged_at_device=at_today(9 + i)) for i in range(3)])
    reasons = (await client.get("/loans/LN-1")).json()["score"]["reasons"]
    assert {"key": "not_reachable", "points": 10} in [{k: r[k] for k in ("key", "points")} for r in reasons]


async def test_officers_get_level_and_rank_but_no_numbers(client, world):
    await add_loan("LN-1", world["asha"], dpd=28, outstanding=900_000, paid_days_ago=None)
    await login(client, "asha@t.in")
    card = (await client.get("/officer/today")).json()["loans"][0]
    score = (await client.get("/loans/LN-1")).json()["score"]
    assert card["level"] == score["level"] == "high" and score["rank"] == 1
    for hidden in ("risk", "priority", "amount_factor"):
        assert hidden not in card and hidden not in score


async def test_managers_see_the_numbers(client, world):
    await add_loan("LN-1", world["asha"], dpd=28)
    await login(client, "manager@t.in")
    score = (await client.get("/loans/LN-1")).json()["score"]
    assert {"risk", "priority", "amount_factor"} <= score.keys()


async def test_card_reason_skips_days_overdue_shown_on_the_bar(client, world):
    await add_loan("LN-1", world["asha"], dpd=28, paid_days_ago=40)
    card = (await (await login(client, "asha@t.in")).get("/officer/today")).json()["loans"][0]
    assert card["card_reason"]["key"] == "last_payment"


async def test_card_shows_days_overdue_when_it_is_the_only_reason(client, world):
    await add_loan("LN-1", world["asha"], dpd=5, paid_days_ago=3)
    card = (await (await login(client, "asha@t.in")).get("/officer/today")).json()["loans"][0]
    assert card["card_reason"]["key"] == "roll_risk"


async def test_untouched_higher_ranked_high_loans_are_listed_as_waiting(client, world):
    await add_loan("LN-1", world["asha"], dpd=28, outstanding=900_000, paid_days_ago=None)
    await add_loan("LN-2", world["asha"], dpd=27, outstanding=800_000, paid_days_ago=None)
    await add_loan("LN-3", world["asha"], dpd=3, outstanding=50_000, paid_days_ago=2)
    await login(client, "asha@t.in")
    cards = {c["loan_id"]: c for c in (await client.get("/officer/today")).json()["loans"]}
    assert [w["loan_id"] for w in cards["LN-3"]["urgent_waiting"]] == ["LN-1", "LN-2"]
    assert cards["LN-1"]["urgent_waiting"] == []
    # a call attempt today counts as touching the loan
    await add(ContactAttempt(loan_id="LN-1", officer_id=world["asha"], type=ContactType.call, at=at_today(9), allowed=True))
    detail = (await client.get("/loans/LN-3")).json()
    assert [w["loan_id"] for w in detail["urgent_waiting"]] == ["LN-2"]


async def test_logged_payment_counts_as_recent_payment(client, world):
    await add_loan("LN-1", world["asha"], dpd=12, paid_days_ago=40)
    await add(Outcome(id=uuid.uuid4(), loan_id="LN-1", officer_id=world["asha"], kind=OutcomeKind.paid,
                      amount=Decimal(10_000), logged_at_device=at_today(10)))
    card = (await (await login(client, "asha@t.in")).get("/officer/today")).json()["loans"][0]
    assert card["self_cure"] == "paid_recently"


async def test_officer_can_read_own_loan(client, world):
    await add_loan("LN-1", world["asha"], phone="9876543210")
    body = (await (await login(client, "asha@t.in")).get("/loans/LN-1")).json()
    assert body["phone_masked"] == "••••••3210"
    assert "9876543210" not in str(body)
    assert len(body["score"]["reasons"]) >= 1


async def test_officer_cannot_read_another_officers_loan(client, world):
    await add_loan("LN-1", world["bala"])
    response = await (await login(client, "asha@t.in")).get("/loans/LN-1")
    assert response.status_code == 404
    assert "Shop" not in response.text


async def test_unknown_and_foreign_loans_look_the_same(client, world):
    await add_loan("LN-1", world["bala"])
    await login(client, "asha@t.in")
    foreign, missing = await client.get("/loans/LN-1"), await client.get("/loans/LN-999")
    assert foreign.status_code == missing.status_code == 404
    assert foreign.json() == missing.json()


async def test_manager_can_read_any_loan(client, world):
    await add_loan("LN-1", world["chitra"])
    assert (await (await login(client, "manager@t.in")).get("/loans/LN-1")).status_code == 200


async def test_detail_lists_contact_attempts_including_blocked(client, world):
    await add_loan("LN-1", world["asha"])
    await add(
        ContactAttempt(loan_id="LN-1", officer_id=world["asha"], type=ContactType.call, at=at_today(10), allowed=True),
        ContactAttempt(loan_id="LN-1", officer_id=world["asha"], type=ContactType.visit, at=at_today(7),
                       allowed=False, blocked_reason="Outside contact hours"),
    )
    attempts = (await (await login(client, "asha@t.in")).get("/loans/LN-1")).json()["contact_attempts"]
    assert [(a["type"], a["allowed"]) for a in attempts] == [("call", True), ("visit", False)]
    assert attempts[1]["blocked_reason"] == "Outside contact hours"


async def test_loan_detail_requires_login(client, world):
    await add_loan("LN-1", world["asha"])
    assert (await client.get("/loans/LN-1")).status_code == 401
