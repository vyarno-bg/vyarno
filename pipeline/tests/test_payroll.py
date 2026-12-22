"""Tests for the BG payroll parameter table and its published payload.

These parameters drive the SPA's gross→net math. The table
(`payroll.BG_PAYROLL_TABLE`) is the single source of truth; the frozen
constants in `site/src/lib/mirror.js` must stay in parity with it (they
are only an offline sentinel). The parity assertions below are the guard:
if the law changes and only one side is updated, a test fails.
"""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

import pytest

from vyarno_pipeline import clock, payroll
from vyarno_pipeline.payroll import (
    BG_PAYROLL_TABLE,
    BGN_PER_EUR,
    EMPLOYER_RATE_DERIVATION,
    NSI_SECTION_DIVISIONS,
    build_payroll_payload,
    build_work_accident_block,
    calendar_gap,
    cited_provisions,
    in_force_entry,
    next_entry,
)
from vyarno_pipeline.sources import dv
from vyarno_pipeline.validate import ValidationError, validate_payroll

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).resolve().parent / "fixtures"
MIRROR_JS = PROJECT_ROOT / "site" / "src" / "lib" / "mirror.js"
PUBLISHED_PAYROLL = PROJECT_ROOT / "data" / "published" / "payroll.json"


def _published_payroll() -> dict:
    """The committed payload. An absent one is a failure, never a skip.

    `data/published/payroll.json` is tracked, so a missing one is not a fresh
    clone or a machine that has never run a refresh — it is a committed file
    somebody deleted or moved, and the two tests below are the only things that
    compare the shipped ceiling against `mirror.js`'s sentinel and against the
    law in force. Standing them down there exits 0 and reads exactly like
    having run them.
    """
    if not PUBLISHED_PAYROLL.exists():
        pytest.fail(
            "data/published/payroll.json is missing. It is committed to the "
            "repository — its absence is the bug, not a reason to stand the "
            "parity and staleness checks down. Restore it with "
            "`git checkout -- data/published/payroll.json`."
        )
    return json.loads(PUBLISHED_PAYROLL.read_text(encoding="utf-8"))


def _mirror_const(name: str) -> float:
    """Read a numeric `export const NAME = <number>;` out of mirror.js.

    The parity test below has to read the SPA's actual sentinel. An earlier
    version hardcoded the same numbers on the Python side and called that a
    parity check — it would have stayed green through any drift in
    mirror.js, which is the only direction the check exists to catch.
    """
    src = MIRROR_JS.read_text(encoding="utf-8")
    m = re.search(rf"export const {re.escape(name)}\s*=\s*([0-9.]+)\s*;", src)
    assert m is not None, (
        f"mirror.js no longer exports a numeric `{name}`. The SPA's offline "
        f"payroll sentinel is gone or was renamed — update both sides."
    )
    return float(m.group(1))


def _mirror_rate_lines() -> dict[str, float]:
    """The five `BG_2026_RATES` employee contribution lines from mirror.js."""
    src = MIRROR_JS.read_text(encoding="utf-8")
    block = re.search(r"BG_2026_RATES = Object\.freeze\(\{(.*?)\}\)", src, re.DOTALL)
    assert block is not None, "mirror.js no longer defines BG_2026_RATES"
    return {k: float(v) for k, v in re.findall(r"(\w+):\s*([0-9.]+),", block.group(1))}


TZPB_FIXTURES = {244982: "dv_zbdoo_2026_tzpb.html", 248405: "dv_zbdoo_2027_tzpb.html"}


def _fixture_tzpb(as_of: date) -> dict:
    """The ТЗПБ appendix the entry in force on `as_of` cites, off the fixture.

    Offline on purpose. `sources/dv.py` owns whether the fetch is correct and
    `test_dv.py` proves it; what this file needs is a real appendix to build
    payloads out of, and reaching the network here would make every payroll
    test fail on a ДВ outage.
    """
    citation = in_force_entry(as_of)["tzpb"]
    page = (FIXTURES / TZPB_FIXTURES[citation["dv_material_id"]]).read_text(encoding="utf-8")
    return {
        "appendix": citation["appendix"],
        "material_id": citation["dv_material_id"],
        "source_url": dv.MATERIAL_URL_TEMPLATE.format(material_id=citation["dv_material_id"]),
        "gazette_issue": citation["gazette_issue"],
        "gazette_date": citation["gazette_date"].isoformat(),
        "activities": dv.parse_tzpb_table(page, citation["appendix"]),
    }


# The ДВ material each cited figure is checked against, offline.
ACT_FIXTURES = {
    247238: "dv_pms_235_2026_min_wage.html",
    238961: "dv_pms_243_2025_min_wage.html",
    4611: "dv_zddfl_2007_flat_tax.html",
}


def _fixture_verified(as_of: date, monkeypatch: pytest.MonkeyPatch) -> dict:
    """What the payroll arm's `verified` holds on `as_of`, off the fixtures.

    It goes through `dv.fetch_provision` rather than restating its result, so
    the shipped payload's minimum wage is compared with the decree's own text
    on every run of this suite and not only on the day somebody refreshed.
    """
    out = {}
    following = next_entry(as_of)
    for cite in [
        *cited_provisions(in_force_entry(as_of), as_of),
        *(cited_provisions(following, as_of) if following else []),
    ]:
        page = (FIXTURES / ACT_FIXTURES[cite["dv_material_id"]]).read_text(encoding="utf-8")
        monkeypatch.setattr(dv, "_get_page", lambda url, page=page: page)
        out[cite["dv_material_id"]] = dv.fetch_provision(
            cite["dv_material_id"],
            expect_issue=cite["gazette_issue"],
            expect_date=cite["gazette_date"].isoformat(),
            quote=cite["quote"],
        )
    return out


def test_in_force_entry_picks_latest_applicable() -> None:
    e = in_force_entry(date(2026, 7, 24))
    assert e["effective_year"] == 2026
    # A date before the whole table falls back to the earliest entry.
    assert in_force_entry(date(2000, 1, 1))["effective_year"] == 2026


def test_employee_rates_sum_to_1378() -> None:
    p = build_payroll_payload(date(2026, 7, 24))
    r = p["employee_contrib_rates"]
    parts = r["pension"] + r["pension2"] + r["sickness_maternity"] + r["unemployment"] + r["health"]
    assert r["total"] == pytest.approx(parts)
    assert r["total"] == pytest.approx(0.1378)


def test_parity_with_spa_frozen_constants() -> None:
    """The published values MUST equal the SPA's offline sentinel.

    `mirror.js#BG_PAYROLL_DEFAULT` is what the SPA computes with until
    `payroll.json` resolves. If the two disagree, the user's net pay changes
    under them mid-paint — and after a legislative change, whichever side
    was forgotten keeps computing last year's law.

    This reads the constants OUT of mirror.js rather than restating them
    here, so drift on either side fails.

    The date pinned here is not arbitrary and is not "today": it is the
    `effective_from` of the entry the sentinel mirrors. `BG_PAYROLL_DEFAULT`
    is a single frozen parameter set, so it can only ever mirror one entry of
    a dated table, and the one it has to mirror is whichever is in force in
    the payload being shipped. Move this date in the same commit that moves
    the sentinel, or this test compares the SPA against a superseded law and
    passes while first paint computes the wrong net pay.
    """
    p = build_payroll_payload(date(2026, 8, 1))
    assert p["income_tax_rate"] == pytest.approx(_mirror_const("BG_2026_INCOME_TAX_RATE"))
    assert p["max_insurable_income_eur"] == pytest.approx(
        _mirror_const("BG_2026_MAX_INSURABLE"), abs=0.01
    )
    assert p["min_wage_gross_eur"] == pytest.approx(
        _mirror_const("BG_2026_MIN_WAGE_GROSS"), abs=0.01
    )


def test_parity_of_every_contribution_line_with_the_spa() -> None:
    """Each of the five employee contribution lines must match mirror.js.

    The SPA applies the total, but it displays the split; a line that drifts
    shows the user a breakdown that doesn't add up to their deduction.
    """
    rates = build_payroll_payload(date(2026, 7, 24))["employee_contrib_rates"]
    mirror = _mirror_rate_lines()
    # mirror.js is camelCase, payroll.py is snake_case — same five lines.
    pairs = {
        "pension": "pension",
        "pension2": "pension2",
        "sickness_maternity": "sicknessMaternity",
        "unemployment": "unemployment",
        "health": "health",
    }
    assert set(mirror) == set(pairs.values()), (
        f"mirror.js BG_2026_RATES lines {sorted(mirror)} no longer match the "
        f"pipeline's {sorted(pairs)}"
    )
    for py_key, js_key in pairs.items():
        assert rates[py_key] == pytest.approx(mirror[js_key], abs=1e-9), (
            f"{py_key}: payroll.py {rates[py_key]} vs mirror.js {mirror[js_key]}"
        )
    assert rates["total"] == pytest.approx(sum(mirror.values()), abs=1e-9)


def test_eur_derived_from_bgn_at_fixed_rate() -> None:
    p = build_payroll_payload(date(2026, 7, 24))
    assert p["bgn_per_eur"] == BGN_PER_EUR
    assert p["max_insurable_income_eur"] == pytest.approx(
        p["max_insurable_income_bgn"] / BGN_PER_EUR, abs=0.01
    )
    assert p["min_wage_gross_eur"] == pytest.approx(p["min_wage_gross_bgn"] / BGN_PER_EUR, abs=0.01)


def test_scheduled_change_surfaced_in_eur() -> None:
    """The mid-2026 max-insurable rise to €2300 must be published so the
    SPA can warn about it — not silently hardcoded."""
    p = build_payroll_payload(date(2026, 7, 24))
    sc = p["scheduled_changes"]
    assert any(
        c["field"] == "max_insurable_income" and c["value_eur"] == pytest.approx(2300.0) for c in sc
    )


# ---------------------------------------------------------------------------
# ЗБДОО 2026 — the ceiling moves on 2026-08-01
# ---------------------------------------------------------------------------


def test_the_ceiling_switches_on_the_legislated_date_and_not_before() -> None:
    """€2111.64 through 2026-07-31, €2300 from 2026-08-01.

    The State Social Insurance Budget Act 2026 was adopted on 2026-07-22 and
    dated 2026-08-01. Publishing the new ceiling early overstates everybody's
    contributions; publishing it late understates them for anyone over the
    line, and silently contradicts the payslip they are holding.
    """
    assert build_payroll_payload(date(2026, 7, 31))["max_insurable_income_eur"] == pytest.approx(
        2111.64
    )
    assert build_payroll_payload(date(2026, 8, 1))["max_insurable_income_eur"] == pytest.approx(
        2300.0
    )
    assert in_force_entry(date(2026, 8, 1))["effective_from"] == date(2026, 8, 1)


def test_the_post_euro_ceiling_is_eur_native_not_a_rounded_bgn_conversion() -> None:
    """€2300 exactly — never 4500 BGN ÷ 1.95583 = €2300.81.

    Bulgaria legislates in euro from 2026-01-01, so the statute says €2300 and
    the BGN figure is the derived one. Press coverage rounds it to "≈4500 лв",
    and converting that back would publish a ceiling €0.81 above the law —
    small, plausible, and wrong for everyone it applies to.
    """
    p = build_payroll_payload(date(2026, 8, 1))
    assert p["max_insurable_income_eur"] == 2300.0
    assert p["max_insurable_income_bgn"] == pytest.approx(2300.0 * BGN_PER_EUR, abs=0.01)
    assert p["max_insurable_income_bgn"] != pytest.approx(4500.0, abs=1.0)


def test_an_entry_must_set_exactly_one_currency_side() -> None:
    """Setting both, or neither, is ambiguous — raise rather than pick one.

    With both set they can disagree, and whichever the builder happens to
    prefer becomes the published figure with no signal that the other exists.
    """
    from vyarno_pipeline.payroll import _pair

    base = {"effective_from": date(2026, 1, 1)}
    with pytest.raises(ValueError, match="exactly one"):
        _pair({**base, "x_eur": 1.0, "x_bgn": 2.0}, "x")
    with pytest.raises(ValueError, match="exactly one"):
        _pair(base, "x")
    assert _pair({**base, "x_bgn": 1213.0}, "x")[0] == pytest.approx(620.20)
    assert _pair({**base, "x_eur": 2300.0}, "x")[1] == pytest.approx(4498.41, abs=0.01)


def test_the_entry_in_force_names_the_gazette_issue_that_promulgated_it() -> None:
    """The four figures on /how/ are captioned off this pair.

    The entry's `source_url` is dv.parliament.bg's landing page because it
    stands over a parameter set four instruments produced, so P9 puts the
    instrument in the caption instead of behind a link and a year identifies no
    act. A figure whose own act is known carries a permalink of its own —
    `max_insurable_income_source`, asserted below.
    """
    p = build_payroll_payload(date(2026, 8, 2))
    assert p["gazette_issue"] == 68
    assert p["gazette_date"] == "2026-07-28"
    # Promulgation starts the clock, so it cannot fall after the entry is in
    # force. Asserted on the shipped pair rather than only inside the guard,
    # because this is the one direction a plausible typo runs.
    assert date.fromisoformat(p["gazette_date"]) <= date.fromisoformat(p["effective_from"])


def test_the_insurable_income_ceiling_carries_a_link_that_reaches_its_act() -> None:
    """A reader can follow the ceiling to the text that sets it.

    ЗБДОО 2026 чл. 9, т. 2, б. „в“ reads «максимален месечен размер на
    осигурителния доход – 2 300 евро», and ДВ material 244982 is where. It is
    per figure because a permalink over the whole set would resolve while
    answering for one.
    """
    as_of = date(2026, 8, 2)
    cite = build_payroll_payload(as_of, tzpb=_fixture_tzpb(as_of))["max_insurable_income_source"]
    assert cite["source_url"].endswith("idMat=244982")
    assert cite["gazette_issue"] == 68
    assert cite["gazette_date"] == "2026-07-28"
    assert "чл. 9" in cite["provision"]


def test_a_ceiling_permalink_this_run_did_not_open_is_refused() -> None:
    """Publishing an id nothing followed is the failure the field exists against.

    `dv.py` refuses a document whose own «брой: N, от дата D» header disagrees
    with the pair cited beside it, so a verified fetch is the only evidence
    that an id addresses the act the entry names. Without one there is no link
    to publish, and the run stops rather than shipping a citation whose only
    backing is that somebody typed it.
    """
    as_of = date(2026, 8, 2)
    good = _fixture_tzpb(as_of)
    # No fetch claims nothing, so it publishes nothing. `validate.py` is what
    # keeps that build out of data/published/, and it already did.
    assert "max_insurable_income_source" not in build_payroll_payload(as_of)
    # A fetch, but of another act's material.
    with pytest.raises(ValueError, match="nothing here has opened"):
        build_payroll_payload(as_of, tzpb={**good, "material_id": 244983})
    # A fetch of the right material under a mis-stated issue.
    with pytest.raises(ValueError, match="nothing here has opened"):
        build_payroll_payload(as_of, tzpb={**good, "gazette_issue": 67})


def test_the_minimum_wage_and_the_flat_tax_cite_the_acts_that_print_them(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Neither figure is in the ЗБДОО the entry is dated by, so each names its own act.

    A reader who opens the act cited beside 620,20 € has to find 1213 lv in it.
    The fixtures are those materials, so a citation moved to an act that does
    not print the figure fails here rather than on a runner ДВ may refuse.
    """
    as_of = date(2026, 12, 20)
    p = build_payroll_payload(as_of, verified=_fixture_verified(as_of, monkeypatch))
    wage, tax = p["min_wage_gross_source"], p["income_tax_rate_source"]
    assert (wage["gazette_issue"], wage["gazette_date"]) == (98, "2025-11-18")
    assert wage["source_url"].endswith("idMat=238961")
    assert (tax["gazette_issue"], tax["gazette_date"]) == (113, "2007-12-28")
    assert tax["source_url"].endswith("idMat=4611")
    # The quote and the figure are typed separately, so hold one to the other.
    acts = in_force_entry(as_of)["own_acts"]
    assert f"{p['min_wage_gross_bgn']:.0f} лв." in acts["min_wage_gross"]["quote"]
    assert f"{p['income_tax_rate'] * 100:.0f} на сто" in acts["income_tax_rate"]["quote"]


def test_a_cited_figure_with_no_link_does_not_publish() -> None:
    as_of = date(2026, 12, 20)
    offline = build_payroll_payload(as_of, tzpb=_fixture_tzpb(as_of))
    with pytest.raises(ValidationError, match="min_wage_gross_source"):
        validate_payroll(offline)


def test_a_parameter_set_from_several_acts_publishes_no_single_issue() -> None:
    """The January entry's ceiling, flat rate and minimum wage are three
    statutes, so no issue number is true of the set. Both keys are still
    present and null: absent would leave a consumer unable to tell that from an
    envelope written before the citation shipped."""
    p = build_payroll_payload(date(2026, 3, 1))
    assert p["gazette_issue"] is None
    assert p["gazette_date"] is None


def test_a_half_written_gazette_citation_is_refused() -> None:
    """ДВ's archive is indexed by issue AND year, so half of one finds nothing,
    and a bare date names a day several issues were promulgated on."""
    from vyarno_pipeline.payroll import _gazette

    base = {"effective_from": date(2026, 8, 1)}
    with pytest.raises(ValueError, match="half a"):
        _gazette({**base, "gazette_issue": 68})
    with pytest.raises(ValueError, match="half a"):
        _gazette({**base, "gazette_date": date(2026, 7, 28)})
    with pytest.raises(ValueError, match="numbers its issues"):
        _gazette({**base, "gazette_issue": 0, "gazette_date": date(2026, 7, 28)})
    with pytest.raises(ValueError, match="after it came into force"):
        _gazette({**base, "gazette_issue": 68, "gazette_date": date(2026, 8, 2)})
    assert _gazette({**base, "gazette_issue": 68, "gazette_date": date(2026, 7, 28)}) == (
        68,
        "2026-07-28",
    )
    assert _gazette(base) == (None, None)


def test_a_scheduled_change_carries_a_real_date_not_a_condition() -> None:
    """`effective_from` on a scheduled change must be parseable as a date.

    A condition in that field — "2026 (pending the regular state budget)" —
    becomes false the moment the budget passes, and nothing can tell: the SPA
    renders "when it does" with no date, so a reader five days from the change
    has no way to know. A date is checkable; a condition is prose that rots.
    """
    for entry in BG_PAYROLL_TABLE:
        for sc in entry["scheduled_changes"]:
            date.fromisoformat(sc["effective_from"])  # raises if it is prose


def test_the_minimum_wage_decree_is_announced_from_the_day_it_was_promulgated() -> None:
    """€660 from 2027-01-01, ПМС № 235, ДВ бр. 100 от 3.11.2026 — and not a day
    before that issue.

    A payload rebuilt for 2 November has to be the one that shipped on
    2 November. Announcing the decree there is the table rewriting what it knew
    on a past day, which is the thing "never mutate an entry" is against.
    """
    assert build_payroll_payload(date(2026, 11, 2))["scheduled_changes"] == []
    (change,) = build_payroll_payload(date(2026, 11, 3))["scheduled_changes"]
    assert change["field"] == "min_wage_gross"
    assert change["value_eur"] == 660.0
    assert change["effective_from"] == "2027-01-01"
    assert (change["gazette_issue"], change["gazette_date"]) == (100, "2026-11-03")
    # The figure in force is untouched: this is an announcement, not the law yet.
    assert build_payroll_payload(date(2026, 12, 31))["min_wage_gross_eur"] == pytest.approx(620.20)


def test_a_scheduled_change_links_only_to_an_act_this_run_opened(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Offline it carries the issue and no link; verified, the link that was
    fetched; and a run that verified some other material stops.

    The site applies this figure from its date with no refresh in between, so
    an amount nobody compared with the decree must not reach `data/published/`
    — `validate.py` refuses the linkless row, and this is what makes the link
    mean something.
    """
    as_of = date(2026, 12, 20)
    assert "source_url" not in build_payroll_payload(as_of)["scheduled_changes"][0]

    verified = _fixture_verified(as_of, monkeypatch)
    with pytest.raises(ValueError, match="this run verified"):
        build_payroll_payload(as_of, verified={k: v for k, v in verified.items() if k == 247238})
    (change,) = build_payroll_payload(as_of, verified=verified)["scheduled_changes"]
    assert change["source_url"].endswith("idMat=247238")

    with pytest.raises(ValueError, match="this run verified"):
        build_payroll_payload(as_of, verified={})
    wrong_issue = {247238: {**verified[247238], "gazette_issue": 99}}
    with pytest.raises(ValueError, match="this run verified"):
        build_payroll_payload(as_of, verified=wrong_issue)


def test_the_set_that_follows_is_published_beside_the_one_in_force(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """An entry dated ahead ships as `next`, whole, until its day comes.

    The boundary is midnight and the site is static, so the December payload
    has to carry January's law for a reader's own date to pick it. The entry
    appended here is a made-up one with a made-up ceiling: what is under test
    is that whatever the table holds for the future is published in the shape
    of the present, and stops being `next` the day it is in force.
    """
    ahead = {
        **BG_PAYROLL_TABLE[-1],
        "effective_from": date(2031, 1, 1),
        "effective_year": 2031,
        "max_insurable_income_eur": 9999.0,
        "scheduled_changes": [],
    }
    ahead.pop("max_insurable_income_gazette")
    monkeypatch.setattr(payroll, "BG_PAYROLL_TABLE", [*BG_PAYROLL_TABLE, ahead])

    assert "next" not in build_payroll_payload(date(2031, 1, 1))
    before = build_payroll_payload(
        date(2030, 12, 31),
        tzpb=_fixture_tzpb(date(2030, 12, 31)),
        next_tzpb=_fixture_tzpb(date(2031, 1, 1)),
    )
    assert before["max_insurable_income_eur"] == BG_PAYROLL_TABLE[-1]["max_insurable_income_eur"]
    after = build_payroll_payload(date(2031, 1, 1), tzpb=_fixture_tzpb(date(2031, 1, 1)))
    # Everything the site reads off the top level, and nothing it does not.
    assert before["next"] == {k: after[k] for k in before["next"]}
    assert before["next"]["effective_from"] == "2031-01-01"
    assert before["next"]["max_insurable_income_eur"] == 9999.0
    assert set(before["next"]) >= {
        "effective_year",
        "employee_contrib_rates",
        "employer_contrib_rates",
        "work_accident",
        "income_tax_rate",
        "min_wage_gross_eur",
        "gazette_issue",
    }


def test_the_2027_set_is_what_its_acts_print_and_unknown_before_they_did() -> None:
    """ЗБДОО 2027 чл. 9, т. 3 and приложение № 2; ПМС № 235; no rate moved.

    A payload rebuilt for 21 December must not hold an act printed on the 22nd.
    """
    assert "next" not in build_payroll_payload(date(2026, 12, 21))

    now = build_payroll_payload(date(2026, 12, 31), tzpb=_fixture_tzpb(date(2026, 12, 31)))
    new = build_payroll_payload(date(2027, 1, 1), tzpb=_fixture_tzpb(date(2027, 1, 1)))
    assert build_payroll_payload(date(2026, 12, 22))["next"]["effective_from"] == "2027-01-01"
    assert (new["max_insurable_income_eur"], new["min_wage_gross_eur"]) == (2400.0, 660.0)
    assert new["max_insurable_income_source"]["source_url"].endswith("idMat=248405")
    for side in ("employee_contrib_rates", "employer_contrib_rates", "income_tax_rate"):
        assert new[side] == now[side], f"{side} moved, and neither budget act moves it"

    old = dv.parse_tzpb_table(
        (FIXTURES / "dv_zbdoo_2026_tzpb.html").read_text("utf-8"),
        in_force_entry(date(2026, 12, 31))["tzpb"]["appendix"],
    )
    fresh = _fixture_tzpb(date(2027, 1, 1))["activities"]
    assert len(fresh) == 87
    assert sum(old[c]["rate_pct"] != fresh[c]["rate_pct"] for c in fresh) == 8


def test_the_spa_sentinel_matches_the_payroll_json_actually_shipped() -> None:
    """Parity against the file on disk, not against a frozen build date.

    The other parity tests pin `date(2026, 7, 24)`, which is right for what
    they check but blind to the case that matters: `data/published/payroll.json`
    is republished with a new ceiling and `mirror.js`'s offline sentinel is
    forgotten. Both would stay green while first paint computed a net pay the
    page then corrected a moment later.
    """
    p = _published_payroll()
    assert p["max_insurable_income_eur"] == pytest.approx(
        _mirror_const("BG_2026_MAX_INSURABLE"), abs=0.01
    ), "data/published/payroll.json and mirror.js's sentinel disagree — bump the sentinel"
    assert p["min_wage_gross_eur"] == pytest.approx(
        _mirror_const("BG_2026_MIN_WAGE_GROSS"), abs=0.01
    )
    assert p["income_tax_rate"] == pytest.approx(_mirror_const("BG_2026_INCOME_TAX_RATE"))
    assert p["employee_contrib_rates"]["total"] == pytest.approx(
        sum(_mirror_rate_lines().values()), abs=1e-9
    )


def _applied_from(payload: dict, today: date) -> date:
    """The set the site computes with on `today`: `next` from its own day on.

    `view/payroll.js#payrollInForce` reads the payload by the reader's date.
    """
    dates = [payload["effective_from"], (payload.get("next") or payload)["effective_from"]]
    return max(day for day in map(date.fromisoformat, dates) if day <= today)


def test_a_january_set_published_in_december_is_not_behind_on_new_year_s_day(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The payload already carries the set; what ДВ refuse that night is a restamp.

    Reading `effective_from` alone, the check below went red at midnight on the
    boundary for every pull request, until a refresh ran and merged, and ДВ
    have refused GitHub's runners for days at a time over one.
    """
    year = BG_PAYROLL_TABLE[-1]["effective_year"] + 1
    january = {**BG_PAYROLL_TABLE[-1], "effective_from": date(year, 1, 1), "effective_year": year}
    monkeypatch.setattr(payroll, "BG_PAYROLL_TABLE", [*BG_PAYROLL_TABLE, january])
    built = build_payroll_payload(date(year - 1, 12, 28))
    assert _applied_from(built, date(year - 1, 12, 31)) < date(year, 1, 1)
    assert (
        _applied_from(built, date(year, 1, 1)) == in_force_entry(date(year, 1, 1))["effective_from"]
    )

    # Published without the set, it is behind from that midnight.
    without = {**built, "next": None}
    assert _applied_from(without, date(year, 1, 1)) < date(year, 1, 1)


def test_the_published_payroll_is_a_pipeline_output_and_never_behind_the_law(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The shipped payload must be this table's own output, and must not be
    computing net pay under a parameter set the law has already replaced.

    Two failures, one test, because they are the two ends of the same missing
    guard: the SPA reads `max_insurable_income_eur` verbatim and compares no
    date to anything. Which parameter set a reader gets is decided once, in
    `in_force_entry`, at the moment a refresh runs — so the page keeps applying
    whatever the last refresh happened to resolve, for as long as nobody runs
    another one.

    **Behind is the failure that hides.** `payroll` carries a 366-day cadence
    (`site/src/lib/payloads.js`) because the table is legislative rather than
    statistical, so a change taking effect on 1 January and going unrefreshed
    raises no staleness banner until the following December. Every net pay,
    every payslip line and the whole tax-wedge curve would be computed under
    superseded law, and each one looks entirely plausible. That is what the
    second assertion is for, and it is the reason this test reads
    `clock.today()` rather than a pinned date: a guard against falling behind
    the calendar cannot itself be frozen to a day.

    **Ahead is deliberate and stays legal here.** A ceiling is enacted weeks
    before it takes effect, and publishing the payload on the day parliament
    dates it — rather than racing a refresh at midnight — is the safer
    direction and the one this repository takes. So the assertion is
    *not behind*, not *equal*.

    The first assertion is what keeps the second honest: a payload assembled by
    hand could satisfy any date check while carrying a figure the table never
    produced. Rebuilding it from its own `as_of` is the cheapest statement of
    the contract the whole repository rests on — `data/published/` is what the
    pipeline emits, so the diff is the review.

    The rebuild reads the ТЗПБ appendix out of the committed ДВ fixture rather
    than off the network, which makes this the check that the shipped
    `work_accident` block is the act's own table and not a hand-edited one. The
    scheduled changes are rebuilt the same way, against the decree's own text.
    """
    p = _published_payroll()

    stamped = date.fromisoformat(p["as_of"])
    following = next_entry(stamped)
    rebuilt = build_payroll_payload(
        stamped,
        tzpb=_fixture_tzpb(stamped),
        next_tzpb=_fixture_tzpb(following["effective_from"]) if following else None,
        verified=_fixture_verified(stamped, monkeypatch),
    )
    assert p == rebuilt, (
        "data/published/payroll.json is not what `build_payroll_payload` emits "
        f"for its own as_of ({p['as_of']}) — it has been edited by hand, or "
        "BG_PAYROLL_TABLE moved under it. Re-run "
        "`vyarno-pipeline refresh --source payroll`."
    )

    applied_from = _applied_from(p, clock.today())
    in_force_from = in_force_entry(clock.today())["effective_from"]
    assert applied_from >= in_force_from, (
        f"data/published/payroll.json applies the parameter set effective "
        f"{applied_from}, but {in_force_from} is the one in force today. Every "
        "net pay on the site is being computed under superseded law, and "
        "payroll's 366-day cadence means the staleness banner will not say so. "
        "Run `vyarno-pipeline refresh --source payroll` and bump the mirror.js "
        "sentinel to match."
    )


@pytest.mark.calendar
def test_the_table_itself_has_not_fallen_behind_the_calendar() -> None:
    """The test above compares the payload with the table. This compares the
    table with the year, and nothing else in the repository does.

    Both halves of the check above resolve through `in_force_entry`, so they
    agree with each other for as long as the newest entry is the newest entry —
    including all of the year AFTER a ЗБДОО nobody transcribed. The payload
    would rebuild, the citation cross-check would keep passing (the `idMat`
    really is last year's act, which is what last year's entry cites), and the
    site would serve a superseded ceiling, employer split and ТЗПБ table with
    every figure looking ordinary.

    The staleness banner does not cover it either: `view/freshness.js` measures
    `as_of`, which every refresh stamps with today. A running pipeline is
    exactly the case where the banner stays quiet — it reports a dead pipeline,
    not a superseded statute.

    A new entry is due every January whether or not a rate moved, because the
    ТЗПБ appendix is re-enacted annually and `tzpb.dv_material_id` addresses one
    act. So the year is the honest thing to assert on.

    Marked `calendar`: no change to the tree makes this red and only one makes
    it green, so CI runs it beside the required checks and never as one.
    """
    newest = BG_PAYROLL_TABLE[-1]
    assert newest["effective_year"] >= clock.today().year, calendar_gap(clock.today())


def test_the_calendar_is_reported_two_weeks_before_the_year_it_is_owed_for(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Silent until mid-December, then says what to add; from 1 January it is
    the tripwire's own message.

    The test above cannot warn: it reads today's year, so it is green on
    31 December and red on 1 January. `freshness-check.yml` prints this every
    Monday, which is the notice. A year whose entry is already in the table owes
    nothing on either side of it.
    """
    year = BG_PAYROLL_TABLE[-1]["effective_year"]
    assert calendar_gap(date(year, 12, 14)) is None
    assert f"no entry for {year + 1}" in calendar_gap(date(year, 12, 15))
    assert f"is for {year}" in calendar_gap(date(year + 1, 1, 1))
    for message in (calendar_gap(date(year, 12, 31)), calendar_gap(date(year + 1, 1, 1))):
        assert "promulgated" in message and "refresh-local SOURCE=payroll" in message

    covered = {**BG_PAYROLL_TABLE[-1], "effective_from": date(year + 1, 1, 1)}
    covered["effective_year"] = year + 1
    monkeypatch.setattr(payroll, "BG_PAYROLL_TABLE", [*BG_PAYROLL_TABLE, covered])
    assert calendar_gap(date(year, 12, 31)) is None
    assert calendar_gap(date(year + 1, 1, 1)) is None
    assert calendar_gap(date(year + 1, 12, 14)) is None


def test_every_employer_rate_reconstructs_from_the_statute_it_cites() -> None:
    """The table's rates against the pieces of law they are summed from.

    This is the only guard on a transcription. `employer_contrib_rates` is five
    literals; nothing else in the repository can tell 8.22 from 8.88, and the
    wrong one is the answer a reader gets by applying КСО's 60:40 to фонд
    „Пенсии“, which is the split that governs the other four funds and not
    that one.

    The employee side is checked from the same table, because if the two are
    derived together and only one is wrong, the derivation is what is wrong.

    **Every entry, not the one in force.** An entry that is not current today
    is one a refresh dated inside its window still resolves to, and nothing
    else in this file reads the January set's employer rates at all — so
    checking `in_force_entry` alone leaves half the table unguarded until the
    day it stops mattering.
    """
    for entry in BG_PAYROLL_TABLE:
        for fund, working in EMPLOYER_RATE_DERIVATION.items():
            where = f"{entry['effective_from']} {fund}: {working['statute']}"
            assert entry["employer_contrib_rates"][fund] == pytest.approx(
                sum(working["employer_parts"]) / 100, abs=1e-9
            ), where
            assert entry["employee_contrib_rates"][fund] == pytest.approx(
                sum(working["employee_parts"]) / 100, abs=1e-9
            ), where


def test_the_pension_fund_is_not_split_sixty_forty() -> None:
    """Пенсии is 7,1+0,56+0,56, and 60:40 of 14,8 is a different number.

    Named on its own because three of the five ARE 60:40, so the wrong rule is
    the one that generalises. It is worth 0,66 points of every labour cost the
    site prints. ДЗПО-УПФ is the other fund 60:40 does not describe — чл. 157,
    ал. 3 sets it at 2,8/2,2 of five points, and the same rule applied there
    would read 3,0.
    """
    entry = in_force_entry(date(2026, 8, 1))
    fund_total = (
        entry["employer_contrib_rates"]["pension"] + entry["employee_contrib_rates"]["pension"]
    )
    assert fund_total == pytest.approx(0.148, abs=1e-9)
    assert entry["employer_contrib_rates"]["pension"] == pytest.approx(0.0822, abs=1e-9)
    assert entry["employer_contrib_rates"]["pension"] != pytest.approx(0.6 * fund_total, abs=1e-4)


def test_the_employer_total_leaves_tzpb_out() -> None:
    """ТЗПБ is per activity, so there is no total that could include it.

    A total quietly carrying the 0,4% floor is the shape that makes the range
    the card prints and the total under it disagree — and it is right for the
    sectors at the floor, which is what makes it survive a spot check.
    """
    p = build_payroll_payload(date(2026, 8, 1), tzpb=_fixture_tzpb(date(2026, 8, 1)))
    lines = {k: v for k, v in p["employer_contrib_rates"].items() if k != "total"}
    assert p["employer_contrib_rates"]["total"] == pytest.approx(sum(lines.values()), abs=1e-9)
    assert p["employer_contrib_rates"]["total"] == pytest.approx(0.1852, abs=1e-9)
    assert p["employer_contrib_rates"]["total"] < 0.1852 + p["work_accident"]["min"]


def test_the_section_map_names_exactly_the_sections_nsi_publish() -> None:
    """A key that stops matching drops that sector's ТЗПБ range silently.

    `sector_salary.json` is what fills the picker, and its `en_name` values are
    НСИ's own — commas without spaces included. A section present in the picker
    and absent here renders no employer figure for whoever chose it; one
    present here and absent from the picker is a range nobody can reach.
    """
    published = json.loads(
        (PROJECT_ROOT / "data" / "published" / "sector_salary.json").read_text(encoding="utf-8")
    )
    offered = {s["en_name"] for s in published["sectors"] if s["en_name"] != "Total"}
    assert set(NSI_SECTION_DIVISIONS) == offered


def test_a_section_spanning_several_rates_publishes_the_span() -> None:
    """Ten of nineteen sections do, and a point estimate would be wrong for most.

    «Преработваща промишленост» is 0,5% for clothing and 1,1% for basic metals.
    Both are in the section a reader picks, so the honest answer is both.
    """
    wa = build_work_accident_block(_fixture_tzpb(date(2026, 8, 1)))
    manufacturing = wa["by_nsi_section"]["Manufacturing"]
    assert (manufacturing["min"], manufacturing["max"]) == (0.005, 0.011)
    # Construction is one rate across all three of its divisions, and still
    # publishes a min and a max — one shape, so no template branches on which.
    construction = wa["by_nsi_section"]["Construction"]
    assert (construction["min"], construction["max"]) == (0.011, 0.011)


def test_section_g_keeps_the_divisions_the_act_says_absorbed_45() -> None:
    """The one entry in the map that no other check can see.

    Everything else about `NSI_SECTION_DIVISIONS` is caught by rebuilding the
    payload: move a division and some section's min or max moves with it. 46,
    47 and 95 all sit at 0,5% in both of ЗБДОО 2026's appendices, so dropping
    95 from section G changes no published figure and the whole suite stays
    green — while quietly deleting the repair half of Rev. 2's division 45 from
    the section a reader picks it by.

    It is also the only join here anybody publishes, which is why it is pinned
    to the membership rather than to a rate: Приложение № 2's Забележка sends
    КИД-2008's 45 to «код 46, 47 и 95 по КИД-2025». The year one of the three
    stops sharing a rate with the others, this is what says which list was
    meant.
    """
    assert set(
        NSI_SECTION_DIVISIONS["Wholesale and retail trade;repair of motor vehicles and motorcycles"]
    ) == {"46", "47", "95"}
    # And 95 stays in section S as well — it is in both, not moved between them.
    assert "95" in NSI_SECTION_DIVISIONS["Other service activities"]


def test_the_span_published_is_the_span_the_act_sets() -> None:
    wa = build_work_accident_block(_fixture_tzpb(date(2026, 8, 1)))
    assert (wa["min"], wa["max"]) == (0.004, 0.011)
    assert wa["appendix"] == "Приложение № 2А към чл. 14, т. 2"
    assert wa["gazette_issue"] == 68


def test_a_section_naming_a_division_the_act_lost_is_refused() -> None:
    """КИД renumbering has to stop the run, not narrow a range.

    A dropped division silently removes its rate from whatever section it
    belonged to, so the section reports a tighter range than the law sets —
    more precise-looking and wrong.
    """
    tzpb = _fixture_tzpb(date(2026, 8, 1))
    del tzpb["activities"]["43"]
    with pytest.raises(ValueError, match="carries no rate for КИД division"):
        build_work_accident_block(tzpb)


def test_the_two_dated_entries_cite_the_appendix_in_force_for_each() -> None:
    """чл. 14 splits 2026, and each entry has to read its own half.

    Both point at the same act, and only the appendix differs — so the failure
    this catches is a copy-paste, which produces a table that is right for
    eighty sectors and wrong for seven.
    """
    jan = in_force_entry(date(2026, 3, 1))["tzpb"]
    aug = in_force_entry(date(2026, 8, 1))["tzpb"]
    assert jan["dv_material_id"] == aug["dv_material_id"] == 244982
    assert jan["appendix"] == "Приложение № 2 към чл. 14, т. 1"
    assert aug["appendix"] == "Приложение № 2А към чл. 14, т. 2"
    # The seven that move: reading January's table in August prices food
    # manufacturing at 0,7% when the law says 0,9%.
    jan_rates = build_work_accident_block(_fixture_tzpb(date(2026, 3, 1)))["by_nsi_section"]
    aug_rates = build_work_accident_block(_fixture_tzpb(date(2026, 8, 1)))["by_nsi_section"]
    assert jan_rates["Professional,scientific and technical activities"]["max"] == 0.007
    assert aug_rates["Professional,scientific and technical activities"]["max"] == 0.005
