"""The Bulgarian item names are the regulation's, letter for letter.

`oj_reg_2024_3159_bg.xhtml.gz` is the Bulgarian Official Journal text of
Commission Delegated Regulation (EU) 2024/3159 as the Publications Office served
it on 2026-12-20 (`ecoicop_bg.REGULATION_BG_XHTML`), gzipped and otherwise
untouched. The `-m live` probe in `test_live_upstreams.py` re-reads it.
"""

import gzip
import re
from pathlib import Path

from vyarno_pipeline.ecoicop_bg import (
    AGGREGATE_NAMES,
    ECOICOP2_BG,
    HICP_SPLITS_BG,
    parse_annex,
)

ANNEX = gzip.decompress(
    (Path(__file__).parent / "fixtures" / "oj_reg_2024_3159_bg.xhtml.gz").read_bytes()
).decode("utf-8")


def test_the_table_is_the_annex_exactly():
    """A name polished here, or one the annex renamed, is a diff on this line."""
    assert parse_annex(ANNEX) == ECOICOP2_BG


def test_the_annex_names_all_thirteen_divisions_and_every_level_below():
    divisions = [c for c in ECOICOP2_BG if len(c) == 4]
    assert divisions == [f"CP{n:02d}" for n in range(1, 14)]
    assert {len(c) for c in ECOICOP2_BG} == {4, 5, 6, 7}


def test_no_durability_tag_or_trailing_stop_survives():
    """The tags are Eurostat's goods/services marker, not part of the name."""
    for code, name in ECOICOP2_BG.items():
        assert name and name == name.strip(), code
        assert not re.search(r"\((НДТ|ПДТ|ДТ|У)\)", name), (code, name)
        assert not name.endswith("."), (code, name)


def test_our_splits_hang_off_a_regulation_subclass_and_never_shadow_one():
    """Ours only where the regulation stops: one digit under a subclass it names."""
    for code in HICP_SPLITS_BG:
        assert re.fullmatch(r"CP\d{6}", code), code
        assert code[:-1] in ECOICOP2_BG, code
        assert code not in ECOICOP2_BG, code


def test_every_aggregate_is_named_in_both_languages():
    for code, (bg, en) in AGGREGATE_NAMES.items():
        assert bg and en, code
        assert code not in ECOICOP2_BG, code
