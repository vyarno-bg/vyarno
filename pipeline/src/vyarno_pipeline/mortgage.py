"""Assemble and validate the BG mortgage panel published as `mortgage.json`.

Two tiers, two plainly different questions. Never blur them:

    new_business       "what a home loan costs if you sign one now"
                       ECB MIR new business, households, house purchase.
                       AAR = the interest rate the payment is computed from.
                       APRC = the same loan's all-in cost, fees included.

    outstanding_stock  "what everyone already paying off a home loan averages"
                       BNB housing-loan book, all vintages.

There is deliberately **no third "best offer" tier.** The predecessor scraped
a comparison site for a "well-shopped offers from ~X%" teaser. Those are
advertised promotional from-rates, conditional on things the number never
states (salary transfer, credit card, insurance bundle), curated editorially,
with no methodology and no guarantee they are current. We now publish the
APRC instead: also "the real cost", but official, monthly, volume-weighted,
fees included, and reported by the banks themselves under regulation. That is
a strictly better answer to the same question — see `docs/data-sources.md`
§"Not available (do not cite as a working source)".

Every gate here is anti-poison: a wrong upstream number should stop the
pipeline, never reach a person deciding on a home loan.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import date
from typing import Any

# --------------------------------------------------------------------------
# Validation bounds
# --------------------------------------------------------------------------
# A BG mortgage rate outside this range means we are reading the wrong cell,
# not that the market moved. Historical context for the width: the BG
# new-business series ranges 2.40%–3.88% since 2020, the outstanding book
# reached ~8% in 2008. Consumer-credit cells in the same BNB workbook read
# ~15%, and that is precisely the mis-read this bound catches.
RATE_MIN_PCT = 0.25
RATE_MAX_PCT = 12.0

# APRC includes fees, so it cannot sit below the interest rate it is built
# from. Small tolerance for the two series' independent rounding.
APRC_BELOW_AAR_TOLERANCE_PP = 0.05

# BNB and ECB MIR describe the SAME outstanding book — BNB is the institution
# that reports MIR to the ECB. They agreed to 0.002 pp at 2026-05. If they
# ever diverge materially, one of the two reads is wrong and we stop.
CROSS_CHECK_TOLERANCE_PP = 0.30

# Enough history for the SPA's trend line, and a guard against a truncated
# response being published as if complete.
MIN_SERIES_MONTHS = 24

# MIR is published with roughly a 6–8 week lag. Past ~150 days the panel is
# stale enough that a user could be quoted something materially different.
MAX_STALENESS_DAYS = 150


class MortgageValidationError(ValueError):
    """A gate failed. The CLI turns this into exit code 3."""


# --------------------------------------------------------------------------
# BNB borrower-based measures (lending limits) — legislative, not scraped
# --------------------------------------------------------------------------
# Hard regulatory limits on every BG mortgage, set by the BNB Governing Council
# under the Law on Credit Institutions and announced in a press release each
# time. Every entry is one decision, quoted from its release in
# docs/sources/legislative.md, and each carries the 5%-of-prior-quarter volume
# a bank may originate outside the limits.
#
# They live here as a dated table for the same reason `payroll.py` does:
# there is no machine-readable feed for them, and publishing them keeps the
# SPA's down-payment and term limits data-driven instead of magic numbers.
# To apply a change, add a NEW dated entry — never mutate an existing one. An
# entry dated ahead is published beside the one in force (`lending_limits_at`),
# and the site moves onto it on its day.
BNB_LENDING_LIMITS = [
    {
        "effective_from": "2024-10-01",
        "ltv_max_pct": 85.0,
        "dsti_max_pct": 50.0,
        "maturity_max_years": 30,
        "deviation_allowance_pct_of_prior_quarter": 5.0,
        "dsti_income_basis": "monthly disposable (net) income of the borrower",
        "source": "bnb",
        "source_url": (
            "https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20240911_1_BG"
        ),
        # What BG borrowers actually average, from the BNB's own monitoring —
        # so the SPA can say where its guidance line sits versus reality. The
        # banking-system series in that PDF, whose newest column is 2024 Q1;
        # it carries its own period because it is years behind every ECB figure
        # beside it and a reader may not take it for this month's (P4).
        "observed_weighted_avg_dsti_pct": 38.5,
        "observed_dsti_ref_period": "2024-Q1",
        "observed_dsti_source_url": (
            "https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/bs_mpp_overview_en.pdf"
        ),
    },
    {
        # Governing Council decision announced 2026-12-07: LTV-O «shall not
        # exceed 80%», DSTI-O «shall not exceed 45%», maturity of 30 years
        # «remains unchanged», the 5% allowance kept, «enters into force on
        # 1 February 2027». Read 2026-12-20 in both language editions.
        "effective_from": "2027-02-01",
        "ltv_max_pct": 80.0,
        "dsti_max_pct": 45.0,
        "maturity_max_years": 30,
        "deviation_allowance_pct_of_prior_quarter": 5.0,
        "dsti_income_basis": "monthly disposable (net) income of the borrower",
        "source": "bnb",
        "source_url": (
            "https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20261207_BG"
        ),
        # The same observation as the entry above, under its own period: the
        # decision changes what a bank may sign, not what borrowers carried.
        "observed_weighted_avg_dsti_pct": 38.5,
        "observed_dsti_ref_period": "2024-Q1",
        "observed_dsti_source_url": (
            "https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/bs_mpp_overview_en.pdf"
        ),
    },
]

# The line the calculator draws. Deliberately stricter than the regulator's
# ceiling and than what BG borrowers average: a payment a bank will approve is
# not the same as a payment that leaves room to live. The UI shows all three
# so "this is a stretch" stays visible rather than being flattered away.
PRUDENT_DSTI_PCT = 30.0


def _limits_block(entry: dict[str, Any]) -> dict[str, Any]:
    """One entry as published, with the two figures the SPA would otherwise
    have to do regulatory arithmetic for."""
    out = dict(entry)
    out["min_down_payment_pct"] = round(100.0 - entry["ltv_max_pct"], 2)
    out["prudent_dsti_pct"] = PRUDENT_DSTI_PCT
    return out


def lending_limits_at(as_of: date) -> dict[str, Any]:
    """The lending limits in force on `as_of`, and under `next` the entry that
    replaces them, when the table already holds one.

    `next` is there because the day a limit changes is БНБ's and the day this
    payload is rebuilt is ours: БНБ refuse datacenter addresses often enough
    that a refresh cannot be promised for any given morning. With the next
    entry already in the payload the site switches by the reader's own date
    and can say what is coming before it does.
    """
    by_date = sorted(BNB_LENDING_LIMITS, key=lambda e: e["effective_from"])
    applicable = [e for e in by_date if date.fromisoformat(e["effective_from"]) <= as_of]
    if not applicable:
        raise MortgageValidationError(
            f"No BNB lending-limit entry effective on {as_of.isoformat()}; "
            f"earliest is {by_date[0]['effective_from']}."
        )
    out = _limits_block(applicable[-1])
    later = by_date[len(applicable) :]
    if later:
        out["next"] = _limits_block(later[0])
    return out


# --------------------------------------------------------------------------
# Gates
# --------------------------------------------------------------------------


def validate_rate_series(series: dict[str, float], name: str) -> None:
    """Bounds + completeness for one monthly rate series."""
    if not series:
        raise MortgageValidationError(f"{name}: series is empty")
    if len(series) < MIN_SERIES_MONTHS:
        raise MortgageValidationError(
            f"{name}: only {len(series)} months, expected at least "
            f"{MIN_SERIES_MONTHS}. Upstream response may be truncated."
        )
    for period, value in series.items():
        if not isinstance(value, (int, float)):
            raise MortgageValidationError(f"{name}: {period} is {value!r}, expected a number")
        if not (RATE_MIN_PCT <= value <= RATE_MAX_PCT):
            raise MortgageValidationError(
                f"{name}: {period} = {value}% is outside the plausible BG "
                f"mortgage range [{RATE_MIN_PCT}, {RATE_MAX_PCT}]%. "
                f"This usually means the wrong cell/series is being read "
                f"(e.g. a consumer-credit column), not a market move."
            )
    periods = list(series)
    if periods != sorted(periods):
        raise MortgageValidationError(f"{name}: periods are not sorted")


def validate_aprc_above_aar(
    aar: dict[str, float],
    aprc: dict[str, float],
) -> None:
    """APRC includes fees, so it must not sit below the AAR."""
    for period in sorted(set(aar) & set(aprc)):
        if aprc[period] < aar[period] - APRC_BELOW_AAR_TOLERANCE_PP:
            raise MortgageValidationError(
                f"APRC {aprc[period]}% is below AAR {aar[period]}% at "
                f"{period} by more than {APRC_BELOW_AAR_TOLERANCE_PP} pp. "
                f"Fees cannot be negative — the two series are probably "
                f"swapped (DATA_TYPE_MIR: R = AAR, C = APRC)."
            )


def validate_freshness(ref_period: str, as_of: date, name: str) -> None:
    """`ref_period` ("YYYY-MM") must not be older than MAX_STALENESS_DAYS."""
    year, month = (int(p) for p in ref_period.split("-"))
    # Compare against the END of the reference month.
    end = date(year + month // 12, month % 12 + 1, 1)
    age = (as_of - end).days
    if age > MAX_STALENESS_DAYS:
        raise MortgageValidationError(
            f"{name}: latest period {ref_period} is {age} days old "
            f"(limit {MAX_STALENESS_DAYS}). Upstream may have stopped "
            f"publishing — do not ship a stale figure as current."
        )


def validate_published_freshness(blocks: dict[str, Any], as_of: date) -> None:
    """Every month a published block dates a figure by is inside the window.

    Walked off the assembled blocks rather than called per series, so a series
    added later is held to it without anyone remembering to: every key named
    `ref_period` or ending in it. Monthly only, and a quarter is refused here;
    a caller with one passes it to its own longer window instead.
    """

    def walk(node: Any, path: str) -> None:
        items = node.items() if isinstance(node, dict) else enumerate(node)
        for key, value in items:
            where = f"{path}.{key}" if isinstance(key, str) else f"{path}[{key}]"
            if isinstance(key, str) and key.endswith("ref_period"):
                if not (isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}", value)):
                    raise MortgageValidationError(
                        f"{where.lstrip('.')}: {value!r} is not a month, so the "
                        f"150-day window cannot date it."
                    )
                validate_freshness(value, as_of, where.lstrip("."))
            elif isinstance(value, dict | list):
                walk(value, where)

    walk(blocks, "")


def newest_shared_period(what: str, **legs: Iterable[str]) -> str:
    """The newest month every one of these publishers carries.

    **Two publishers on one figure are two calendars.** `release_calendar.py`
    records both windows and they do not coincide: БНБ re-upload their
    workbooks from the 24th, the ЕЦБ's MIR release for the same month lands
    between the last day of M+1 and the 5th of M+2. So for a few days a month
    the workbooks carry a month MIR does not, and a check that took each side's
    own newest reading compared July's balance against June's price. On
    2026-08-27 that failed both arms with an accusation neither publisher had
    earned: 0.4554 pp on the card cell, and 2.8634 pp on a fixation bucket
    where the ЕЦБ's newest was two months back because they omit a month
    nobody lent in.

    Pinning the pair here is what makes the disagreement mean something. The
    month one publisher had first is not dropped — its own series keeps it, and
    the run after the other catches up publishes it beside a check that ran.
    """
    periods = {leg: set(months) for leg, months in legs.items()}
    shared = set.intersection(*periods.values()) if periods else set()
    if not shared:
        raise MortgageValidationError(
            f"{what}: no month is carried by all of "
            + "; ".join(
                f"{leg} (newest {max(months, default='none')})" for leg, months in periods.items()
            )
            + ". An unrun cross-check must not read as a passing one."
        )
    return max(shared)


def series_through(series: dict[str, float], period: str) -> dict[str, float]:
    """One publisher's series, cut where the block that carries it publishes.

    The site draws the card above a curve as that curve's own last point, so a
    series running past the month `newest_shared_period` pinned its block to
    puts a reading no cross-check saw under the month before it. The extra
    month is not lost — the run after the other publisher catches up ships it.
    """
    return {p: v for p, v in series.items() if p <= period}


# БНБ's workbook against MIR on a new loan's rate. The same cells to 0.005 pp,
# the rounding of MIR's second decimal, in every month of 2026; БНБ may revise a
# month in the workbook that MIR has yet to take, and this leaves room for it.
EARLY_RATE_TOLERANCE_PP = 0.1


def rate_ahead_of_ecb(
    bnb: dict[str, float | None], ecb: dict[str, float], what: str
) -> dict[str, Any] | None:
    """БНБ's rate for the months the ЕЦБ have yet to publish, or None when level.

    БНБ report MIR to the ЕЦБ and upload the same rate to their own workbook
    first: October 2026 was in it on 24 November and in MIR on 3 December. The
    last month both carry is what shows the column is still that rate. The
    caller holds the months ahead to the product's own band.
    """
    last = latest_period(ecb)
    ahead = {p: v for p, v in sorted(bnb.items()) if p > last and v}
    if not ahead:
        return None
    ours = bnb.get(last)
    if not ours or abs(ours - ecb[last]) > EARLY_RATE_TOLERANCE_PP:
        raise MortgageValidationError(
            f"{what}: БНБ's workbook reads {ours}% at {last} and ЕЦБ MIR {ecb[last]}%, more than "
            f"{EARLY_RATE_TOLERANCE_PP} pp apart. The column and the key have stopped being one "
            f"rate, so БНБ's months after it are not the ЕЦБ's either."
        )
    newest = max(ahead)
    return {"ref_period": newest, "value_pct": ahead[newest], "series_by_period": ahead}


def rate_at(series: dict[str, float], period: str, whose: str, what: str) -> float:
    """One publisher's reading at the month a cross-check is being made at.

    Reached only when a caller pinned the pair to a month one side does not
    have, which `newest_shared_period` exists to prevent — so it names that
    rather than raising a bare KeyError two frames down.
    """
    if period not in series:
        raise MortgageValidationError(
            f"{what}: {whose} carries no {period} to check against "
            f"(newest {max(series, default='none')}). The two sides of a "
            f"cross-check are pinned to a month they share."
        )
    return series[period]


def cross_check_outstanding(
    bnb: dict[str, float],
    ecb: dict[str, float],
    period: str,
) -> dict[str, Any]:
    """BNB vs ECB MIR on the outstanding book at one month — they must agree.

    Same underlying data reported by the same institution, so this is a
    genuine integrity check rather than a comparison of two estimates. It takes
    the month rather than the two readings because the two reach it four days
    apart — `newest_shared_period` is where that is argued.
    """
    what = "Outstanding-stock cross-check"
    bnb_pct = rate_at(bnb, period, "БНБ", what)
    ecb_pct = rate_at(ecb, period, "ЕЦБ MIR", what)
    delta = round(abs(bnb_pct - ecb_pct), 4)
    if delta > CROSS_CHECK_TOLERANCE_PP:
        raise MortgageValidationError(
            f"Outstanding-stock cross-check failed: BNB {bnb_pct}% vs "
            f"ECB MIR {ecb_pct}% differ by {delta} pp (tolerance "
            f"{CROSS_CHECK_TOLERANCE_PP} pp). These are the same book — one "
            f"of the two reads is wrong. Re-verify the BNB housing column "
            f"and the ECB series key before publishing."
        )
    return {
        "bnb_outstanding_pct": bnb_pct,
        "ecb_mir_outstanding_pct": ecb_pct,
        "delta_pp": delta,
        "tolerance_pp": CROSS_CHECK_TOLERANCE_PP,
        "status": "ok",
        "why": (
            "BNB reports MFI Interest Rate Statistics to the ECB, so the two "
            "describe the same outstanding housing-loan book. Agreement here "
            "is evidence both cells are being read correctly."
        ),
    }


# The four fixation buckets are the whole of new housing lending, so they add
# up to the total БНБ prints beside them. The slack is rounding on five printed
# figures, not a modelling allowance: a ten-thousandth of a month's lending.
FIXATION_SUM_TOLERANCE_EUR_M = 0.05
# БНБ's rate for the whole is their four rates weighted by their four amounts, to
# the four decimals they store: within 0.00012 in all 238 months to 2026-10.
FIXATION_BLEND_TOLERANCE_PP = 0.001

# A BUCKET is not a market average and cannot be bounded like one. The thin ones
# hold a single month's slice — «над 10 години» has taken as little as €24,000,
# which is one loan — so its printed rate is that borrower's rate: measured,
# buckets run 1.76% to 14.82% while the month's own total never passes 9.45%.
# Hence the total keeps the headline band above and the buckets get this.
#
# **It does not separate housing from consumer credit, and nothing here claims
# it does.** The consumer block in the same workbook reads 8.7–13.4%, inside
# this range on both ends. What stops us reading that block is the header
# assertion in `sources/bnb.py`, which checks the four bucket LABELS sit where
# the housing block says they do. This bound catches a decimal point, not a
# column.
BUCKET_RATE_MAX_PCT = 16.0

# `pure new loans` and `renegotiation` partition `new business` by the ЕЦБ's own
# definition, and BG reports them to the cent: the largest disagreement over 78
# months is 0.01. Anything past this is not rounding, it is the two series
# having stopped describing one population.
SPLIT_SUM_TOLERANCE_EUR_M = 0.05

# The one VOLUME two publishers answer for: MIR `A2C.A.B.A` against the БНБ
# workbook's total over its four buckets. Measured over 2020-01..2026-05 they
# sit at most 0.557% apart (0.282% after the changeover); the lev leg without
# its euro-denominated loans is 1.86-16.90% off and unconverted lev about 90%,
# so 1% is a bound on the publishers' disagreement and nothing wider.
NEW_BUSINESS_VOLUME_TOLERANCE_PCT = 1.0


def validate_fixation_rows(rows: list[dict[str, Any]]) -> None:
    """The four buckets are all of new housing lending, and each is plausible.

    Two failures, and the first is why this gate is worth its lines. БНБ
    reordering the housing block would move money between buckets while leaving
    every total intact — the sum check cannot see that, so `bnb.py` asserts the
    labels — but a bucket dropping out of the workbook, or a column drifting
    into the consumer block beside it, breaks the sum and is caught here.
    """
    if len(rows) < MIN_SERIES_MONTHS:
        raise MortgageValidationError(
            f"BNB fixation split: only {len(rows)} months, expected at least {MIN_SERIES_MONTHS}."
        )
    for row in rows:
        total = row["total_eur_m"]
        parts = row["volume_eur_m"]
        if total is None or any(v is None for v in parts.values()):
            raise MortgageValidationError(
                f"BNB fixation split: {row['period']} has an unreadable cell — "
                f"total {total!r}, buckets {parts!r}."
            )
        summed = sum(parts.values())
        if abs(summed - total) > FIXATION_SUM_TOLERANCE_EUR_M:
            raise MortgageValidationError(
                f"BNB fixation split: {row['period']} buckets sum to {summed:.3f} m "
                f"against a printed total of {total:.3f} m, over the "
                f"{FIXATION_SUM_TOLERANCE_EUR_M} m tolerance. A bucket is missing or "
                f"a column has drifted out of the housing block."
            )
        if not (RATE_MIN_PCT <= row["total_rate_pct"] <= RATE_MAX_PCT):
            raise MortgageValidationError(
                f"BNB fixation split: {row['period']} total rate {row['total_rate_pct']}% is "
                f"outside the headline band [{RATE_MIN_PCT}, {RATE_MAX_PCT}]%."
            )
        # A bucket nobody lent into carries a rate of 0, which is not a rate.
        for bucket, volume in parts.items():
            rate = row["rate_pct"][bucket]
            if volume > 0 and not (RATE_MIN_PCT <= rate <= BUCKET_RATE_MAX_PCT):
                raise MortgageValidationError(
                    f"BNB fixation split: {row['period']} {bucket} lent {volume} m at "
                    f"{rate}%, outside [{RATE_MIN_PCT}, {BUCKET_RATE_MAX_PCT}]%."
                )
        # The one check here a swapped pair of rates cannot pass, or a decimal
        # point in a bucket too thin to move anything else.
        blend = sum(v * (row["rate_pct"][b] or 0) for b, v in parts.items()) / summed
        if abs(blend - row["total_rate_pct"]) > FIXATION_BLEND_TOLERANCE_PP:
            raise MortgageValidationError(
                f"BNB fixation split: {row['period']} buckets blend to {blend:.4f}% by "
                f"volume against a printed {row['total_rate_pct']}% for the whole. A rate "
                f"sits beside another bucket's amount, or one was misread."
            )


def cross_check_fixation_rates(
    bnb_rates: dict[str, float | None],
    ecb_series: dict[str, dict[str, float]],
    period: str,
) -> None:
    """БНБ and ЕЦБ MIR on the same four buckets — the same reason as the book.

    The SPLIT is БНБ's alone: MIR's euro leg publishes no volume by fixation,
    so nothing confirms how the month divides between the four. Its total is a
    different matter and `cross_check_new_business_volume` holds that against
    MIR. A bucket only one of them prints AT `period` is skipped rather than
    failed: the ЕЦБ omit a month nobody lent in and БНБ print a zero.

    **A bucket is the reason this takes a month rather than four readings.**
    Each of these series is thin enough to skip months — `5y_to_10y` has no
    2026-06 at all — so the newest reading in one of them can be a quarter old
    while the workbook's newest is last month, and comparing them says nothing
    about either. `newest_shared_period` picks the month.
    """
    for bucket, series in ecb_series.items():
        bnb_pct, ecb_pct = bnb_rates.get(bucket), series.get(period)
        if not bnb_pct or not ecb_pct:
            continue
        if abs(bnb_pct - ecb_pct) > CROSS_CHECK_TOLERANCE_PP:
            raise MortgageValidationError(
                f"Fixation cross-check failed on {bucket} at {period}: BNB {bnb_pct}% "
                f"vs ECB MIR {ecb_pct}% differ by {abs(bnb_pct - ecb_pct):.4f} pp (tolerance "
                f"{CROSS_CHECK_TOLERANCE_PP} pp). The workbook column and the series "
                f"key have stopped describing the same bucket."
            )


def all_loans_in_euro(
    lev: dict[str, float], euro: dict[str, float], euro_from: str, bgn_per_eur: float
) -> dict[str, float]:
    """Every loan of the month, in millions of euro, whichever currency it was signed in.

    Before `euro_from` MIR count the loans made in lev and those made in euro
    apart. The euro ones grew to 119.64 m of 829.82 m in 2025-12, and 2025 read
    from the lev series alone is 432 m of new business short.
    """
    missing = sorted(p for p in lev if p < euro_from and p not in euro)
    if missing:
        raise MortgageValidationError(
            f"New-business volume: MIR's euro leg carries no {missing[0]}, so that month "
            f"would be the loans made in lev alone."
        )
    before = {p: round(v / bgn_per_eur + euro[p], 2) for p, v in lev.items() if p < euro_from}
    return dict(sorted({**before, **{p: v for p, v in euro.items() if p >= euro_from}}.items()))


def cross_check_new_business_volume(
    ecb_volume_eur: dict[str, float],
    bnb_totals: dict[str, float],
) -> dict[str, Any]:
    """ЕЦБ MIR and the БНБ workbook on how much was lent, every month both carry.

    БНБ's total counts every loan in euro, so this is the gate on the conversion
    and on the addition too: lev left unconverted, or the loans made in euro
    missing from a month before the changeover, fails here.

    Raises when a month is over tolerance, and returns what it compared so the
    run's log can say how far apart the two publishers actually were rather
    than only that they passed.
    """
    months = sorted(ecb_volume_eur.keys() & bnb_totals.keys())
    if not months:
        raise MortgageValidationError(
            f"New-business volume cross-check has no month to compare: ЕЦБ covers "
            f"{sorted(ecb_volume_eur)[-1:]}, the БНБ workbook {sorted(bnb_totals)[-1:]}. "
            f"One of the two stopped where the other did not, and an unrun "
            f"cross-check must not read as a passing one."
        )
    worst_period, worst_pct = "", 0.0
    for period in months:
        ecb, bnb = ecb_volume_eur[period], bnb_totals[period]
        if not ecb:
            continue
        deviation = abs(bnb - ecb) / ecb * 100
        if deviation > worst_pct:
            worst_period, worst_pct = period, deviation
        if deviation > NEW_BUSINESS_VOLUME_TOLERANCE_PCT:
            raise MortgageValidationError(
                f"New-business volume cross-check failed at {period}: ЕЦБ MIR "
                f"{ecb:.2f} m in euro vs the БНБ workbook {bnb} m, {deviation:.3f}% "
                f"apart (tolerance {NEW_BUSINESS_VOLUME_TOLERANCE_PCT}%). Measured, "
                f"these two sit within 0.56% every month from 2020-01; a gap this "
                f"size is lev left unconverted, the loans made in euro left out, a "
                f"month read out of step or a different column."
            )
    return {
        "months": len(months),
        "since": months[0],
        "worst_period": worst_period,
        "worst_pct": round(worst_pct, 4),
        "tolerance_pct": NEW_BUSINESS_VOLUME_TOLERANCE_PCT,
    }


def validate_new_business_split(
    total: dict[str, float],
    pure: dict[str, float],
    renegotiated: dict[str, float],
) -> None:
    """Pure new lending plus renegotiation is new business, month by month."""
    shared = sorted(set(total) & set(pure) & set(renegotiated))
    if not shared:
        raise MortgageValidationError(
            "New-business split: the three volume series share no month. "
            "The pure/renegotiated legs start at 2020-01 — check the splice."
        )
    for period in shared:
        summed = pure[period] + renegotiated[period]
        if abs(summed - total[period]) > SPLIT_SUM_TOLERANCE_EUR_M:
            raise MortgageValidationError(
                f"New-business split: {period} pure {pure[period]} + renegotiated "
                f"{renegotiated[period]} = {summed:.3f} m against new business "
                f"{total[period]} m. IR_BUS_COV P and R partition N — one of the "
                f"three keys is reading a different population."
            )


def latest_period(series: dict[str, float]) -> str:
    """Newest "YYYY-MM" key in a sorted-by-period series."""
    if not series:
        raise MortgageValidationError("cannot take latest period of an empty series")
    return max(series)
