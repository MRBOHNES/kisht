from app.nudge import ListedLoan, urgent_waiting


def listed(*specs):
    return [ListedLoan(f"LN-{i}", level, touched) for i, (level, touched) in enumerate(specs, start=1)]


def test_untouched_high_loans_above_are_waiting():
    ranked = listed(("high", False), ("high", False), ("medium", False))
    assert urgent_waiting(ranked, "LN-3") == ["LN-1", "LN-2"]


def test_touched_loans_and_lower_levels_do_not_count():
    ranked = listed(("high", True), ("medium", False), ("high", False), ("low", False))
    assert urgent_waiting(ranked, "LN-4") == ["LN-3"]


def test_loans_ranked_below_are_ignored():
    ranked = listed(("medium", False), ("high", False))
    assert urgent_waiting(ranked, "LN-1") == []


def test_top_loan_never_gets_a_nudge():
    assert urgent_waiting(listed(("high", False), ("high", False)), "LN-1") == []


def test_at_most_two_are_listed():
    ranked = listed(("high", False), ("high", False), ("high", False), ("low", False))
    assert urgent_waiting(ranked, "LN-4") == ["LN-1", "LN-2"]


def test_loan_outside_todays_list_sees_all_waiting_high_loans():
    assert urgent_waiting(listed(("high", False), ("low", False)), "LN-99") == ["LN-1"]
