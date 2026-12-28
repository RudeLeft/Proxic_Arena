"""Spec 0273 -- the Windows Deck Builder's own answers to a fixed set of searches.

Runs the Windows app's search code (``../Proxic_Deck_Builder/mtgdb``; read and
run, never written into; retired 2026-12-26, AGENTS ISO-002) over Arena's test card file
(``server/src/test/resources/cards/``: the 2,081 printings, the catalogs and the
rules' supertypes) and writes, for every search, what the Windows app answers:
the printings in its order, the count, every live count and the pickers' word
lists. ``frontend/src/search/windowsSame.test.ts`` runs the same searches through
Arena's engine and compares.

The searches start from the Windows Search screen's real defaults (Cards only,
English only, every printing type, Minimum 1), as its own harness learned the
hard way (``search.md`` §1): its index sat unused for weeks because the tests
never sent what the screen sends.

Run from a scratch folder so no Python cache or database lands anywhere else:

    cd Proxic_Arena/local/tmp/<scratch>
    python -I -B -X utf8 -X pycache_prefix=pyc <repo>/scripts/upkeep/search-windows-expected.py <repo>

It writes ``frontend/src/search/testdata/windows-expected.json.gz`` in <repo>
and leaves its database in the current folder (delete it afterwards).
"""

from __future__ import annotations

import gzip
import json
import random
import sys
from pathlib import Path

REPO = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent.parent
WINDOWS = REPO.parent / "Proxic_Deck_Builder"
if not (WINDOWS / "mtgdb").is_dir():
    # A worktree sits two folders deeper than the main checkout.
    WINDOWS = REPO.parent.parent.parent / "Proxic_Deck_Builder"
sys.path.insert(0, str(WINDOWS))

from mtgdb.database.db import CardDB  # noqa: E402
from mtgdb.database.schema import RULES_SUPERTYPES_META_KEY  # noqa: E402
from mtgdb.database.sync import _extract_comprehensive_rules_supertypes  # noqa: E402
from mtgdb.search.context import SearchContextController  # noqa: E402
from mtgdb.search.facet_index import FacetIndex  # noqa: E402
from mtgdb.search.models import SearchCriteria  # noqa: E402
from mtgdb.search.repository import SearchRepository  # noqa: E402

CARDS = REPO / "server/src/test/resources/cards"
OUT = REPO / "frontend/src/search/testdata/windows-expected.json.gz"

# The Search screen's defaults (mtgdb/ui/search.py: the mode variables, English
# only on, every platform ticked, the Minimum box's "1"; Cards only).
DEFAULTS = dict(
    content_types=("card",), lang="en", games=("paper", "arena", "mtgo"),
    paper_only=False, pip_min=1.0, text_mode="all", card_type_mode="any",
    supertype_mode="any", subtype_mode="any", keyword_mode="any",
    color_mode="within", color_scope="identity", produces_mode="includes",
    mana_feature_mode="any", special_property_mode="any",
    status_property_mode="any", layout_mode="any", pip_mode="all",
)

FIELDS = (
    "result_count", "card_type_counts", "supertype_counts", "subtype_counts",
    "keyword_counts", "color_counts", "produces_counts", "layout_counts",
    "rarity_counts", "numeric_ranges", "numeric_applicability", "release_years",
    "release_year_counts", "mana_feature_counts", "special_property_counts",
    "status_property_counts", "pip_counts", "content_counts", "game_counts",
    "set_type_counts", "set_counts", "english_count", "all_language_count", "format_counts",
)


def plain(value):
    if isinstance(value, dict):
        return {str(k): plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [plain(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def main():
    objects = json.load(gzip.open(CARDS / "default-cards-slice.json.gz", "rt", encoding="utf-8"))
    position = {card["id"]: i for i, card in enumerate(objects)}
    catalogs = json.loads((CARDS / "catalogs.json").read_text(encoding="utf-8"))
    supertypes = _extract_comprehensive_rules_supertypes((CARDS / "rules.txt").read_text(encoding="utf-8"))

    db = CardDB(str(Path.cwd() / "windows-search.db"))
    db.load_cards(objects)
    db.store_catalogs(catalogs)
    db.set_meta(RULES_SUPERTYPES_META_KEY, json.dumps(supertypes))
    repo = SearchRepository(db)
    reader = db.open_reader()
    raw = [dict(r) for r in reader.execute("SELECT id, " + ", ".join(FacetIndex.INDEX_COLUMNS) + " FROM cards")]
    index = FacetIndex(raw)
    ctrl = SearchContextController(repo)
    ctrl._facet_index_disabled = True

    vocab_cache = {}

    def vocabulary(crit):
        key = (tuple(crit.content_types), crit.paper_only, tuple(crit.games), tuple(crit.set_types or ()))
        if key not in vocab_cache:
            scope = dict(content_types=list(crit.content_types), paper_only=crit.paper_only, games=list(crit.games))
            subtypes = repo.subtype_catalog(**scope)
            keywords = repo.keyword_catalog(**scope)
            card_types = list(repo.card_types(**scope))
            supers = list(repo.supertypes(**scope))
            vocab_cache[key] = dict(
                card_types=card_types, supertypes=supers, subtypes=subtypes, keywords=keywords,
                layouts=repo.layouts(**scope),
                equivalent_layouts=list(repo.equivalent_layouts(
                    **scope, card_types=card_types, supertypes=supers, subtypes=subtypes, keywords=keywords)),
                rarities=list(repo.rarities(**scope)), release_years=list(repo.release_years(**scope)),
                set_types=repo.set_types(**scope),
                sets=repo.sets(sorted(crit.set_types) if crit.set_types else None, **scope),
                formats=list(repo.formats_by_status(**scope)["playable"]))
        return vocab_cache[key]

    def context(crit, vocab):
        # As the screen asks (ui/search.py _request_search_context): the set
        # types sorted, the eligible sets.
        payload = ctrl._vocabulary_payload(
            card_types=vocab["card_types"], supertypes=vocab["supertypes"], subtypes=vocab["subtypes"],
            keywords=vocab["keywords"], layouts=vocab["layouts"], rarities=vocab["rarities"], formats=vocab["formats"],
            set_types=sorted((t for t, _n in vocab["set_types"]), key=str.casefold), sets=vocab["sets"])
        counts = index.context_counts(crit, payload)  # the screen's path; None for a Minimum above 1
        if counts is None:
            ctrl._generation += 1
            snap = ctrl._prepare(ctrl._generation, crit, payload)
            counts = {name: getattr(snap, name) for name in FIELDS}
        # Count lists keep only their non-zero choices: every other choice of
        # the search's word lists is 0 (its "vocabulary" names them all).
        return {name: plain({k: v for k, v in counts[name].items() if v} if name.endswith("_counts")
                            else counts[name]) for name in FIELDS}

    battery = criteria_battery(objects, vocabulary(SearchCriteria.from_mapping(DEFAULTS)), supertypes)
    results = []
    vocabularies = []
    for fields in battery:
        crit = SearchCriteria.from_mapping({**DEFAULTS, **fields})
        _cols, rows = db.search_projection(connection=reader, columns=("id",), **crit.query_arguments())
        vocab = plain(vocabulary(crit))
        if vocab not in vocabularies:
            vocabularies.append(vocab)
        results.append({
            "criteria": plain({**DEFAULTS, **fields}),
            "printings": [position[row[0]] for row in rows],
            "count": repo.count(crit, reader),
            "context": context(crit, vocab),
            "vocabulary": vocabularies.index(vocab),
        })
    reader.close()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    document = {
        "madeBy": "scripts/upkeep/search-windows-expected.py (spec 0273), the Windows Deck Builder's own search code",
        "cards": "server/src/test/resources/cards/default-cards-slice.json.gz, by position",
        "defaults": plain(DEFAULTS),
        "vocabularies": vocabularies,
        "searches": results,
    }
    data = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    OUT.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"{len(results)} searches -> {OUT}")


def criteria_battery(objects, vocab, supertypes):
    """The fixed searches: named traps first, then random ones from the harness's dimensions."""
    names = [
        {},
        {"name": "eowyn"}, {"name": "\u00c9OWYN"}, {"name": "aether"}, {"name": "lim-dul"}, {"name": "%"},
        {"text": ['"deals 2 damage"']}, {"text": ["draw", "card"], "text_mode": "all"},
        {"text": ["flying", "haste"], "text_mode": "any"}, {"text": ["graveyard"], "text_mode": "none"},
        {"subtypes": ["Urza"]}, {"subtypes": ["Urza's"]}, {"subtypes": ["Saga"]},
        {"power_min": 0.0}, {"power_min": 1.0, "power_max": 1.0}, {"toughness_max": 9.0},
        {"content_types": ("card", "token", "emblem", "art"), "power_min": 1.0},
        {"content_types": ("card", "token", "emblem", "art"), "lang": ""},
        {"produces": ["C"], "produces_mode": "includes"}, {"produces": ["B"], "produces_mode": "within"},
        {"colors": ["C"], "color_mode": "exact"}, {"colors": ["C"], "color_scope": "colors"},
        {"colors": ["U", "R"], "color_mode": "exact", "color_scope": "colors"},
        {"pips": ["R"], "pip_mode": "any", "pip_min": 2.0}, {"pips": ["B", "G"], "pip_mode": "all", "pip_min": 3.0},
        {"pips": ["W"], "pip_mode": "none"},
        {"mana_features": ["hybrid_mana"]}, {"mana_features": ["phyrexian_mana", "has_x_cost"], "mana_feature_mode": "all"},
        {"special_properties": ["top_heavy"]}, {"special_properties": ["variable_stats"]},
        {"special_properties": ["multi_faced"], "special_property_mode": "none"},
        {"status_properties": ["universes_beyond"]}, {"status_properties": ["reserved"]},
        {"layouts": ["transform", "modal_dfc"]}, {"layouts": ["normal"], "layout_mode": "none"},
        {"loyalty_min": 4.0}, {"defense_min": 1.0}, {"released_from": 2020.0, "released_to": 2022.0},
        {"games": ["arena"]}, {"games": ["paper"], "paper_only": True}, {"games": ["mtgo", "arena"]},
        {"set_types": ["expansion"]}, {"set_types": ["masters", "core"]},
        {"lang": ""}, {"rarities": ["mythic"]}, {"card_types": ["Creature", "Artifact"], "card_type_mode": "all"},
        {"supertypes": ["Legendary"], "card_types": ["Planeswalker"]},
        {"keywords": ["Flying"], "keyword_mode": "none", "card_types": ["Creature"]},
    ]
    # One set alone orders by collector number.
    one_set = vocab["sets"][0][0]
    names.append({"set_codes": [one_set]})
    names.append({"set_codes": [one_set], "content_types": ("card", "token", "emblem", "art"), "lang": ""})

    rng = random.Random(273)
    lists = {
        "card_types": list(vocab["card_types"]), "supertypes": list(vocab["supertypes"]),
        "subtypes": [v for v, _c in vocab["subtypes"]], "keywords": [v for v, _c in vocab["keywords"]],
        "layouts": [v for v, _n in vocab["layouts"]], "rarities": list(vocab["rarities"]),
        "set_types": [t for t, _n in vocab["set_types"]], "sets": [c for c, _n in vocab["sets"]],
    }
    colors = ["W", "U", "B", "R", "G"]
    words = ["draw", "damage", "creature", "token", "flying", "destroy", "counter", "target",
             "add", "life", '"deals 3 damage"', "draw a card", '"tap target"', "graveyard"]

    def pick(items, lo=1, hi=2):
        k = rng.randint(lo, min(hi, len(items)))
        return rng.sample(items, k)

    dimensions = [
        lambda c: c.update(card_types=pick(lists["card_types"]), card_type_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(supertypes=pick(lists["supertypes"]), supertype_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(subtypes=pick(lists["subtypes"]), subtype_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(keywords=pick(lists["keywords"]), keyword_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(colors=pick(colors, 1, 3), color_mode=rng.choice(("within", "exact", "includes")),
                           color_scope=rng.choice(("identity", "colors"))),
        lambda c: c.update(produces=pick(colors + ["C"], 1, 2), produces_mode=rng.choice(("includes", "exact", "within"))),
        lambda c: c.update(mana_features=pick(["hybrid_mana", "phyrexian_mana", "has_x_cost"], 1, 2),
                           mana_feature_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(special_properties=pick(["multi_faced", "variable_stats", "top_heavy", "color_indicator"], 1, 2),
                           special_property_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(status_properties=pick(["universes_beyond", "not_universes_beyond", "reserved"], 1, 2),
                           status_property_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(layouts=pick(lists["layouts"]), layout_mode=rng.choice(("any", "none"))),
        lambda c: c.update(rarities=pick(lists["rarities"], 1, 2)),
        lambda c: c.update(cmc_min=float(rng.randint(0, 3)), cmc_max=float(rng.randint(3, 8))),
        lambda c: c.update(power_min=float(rng.randint(0, 2)), power_max=float(rng.randint(2, 6))),
        lambda c: c.update(toughness_max=float(rng.randint(1, 6))),
        lambda c: c.update(power_min=float(rng.randint(3, 5))),
        lambda c: c.update(loyalty_min=float(rng.randint(2, 5))),
        lambda c: c.update(defense_min=float(rng.randint(1, 4))),
        lambda c: c.update(text=pick(words, 1, 2), text_mode=rng.choice(("all", "any", "none"))),
        lambda c: c.update(name=rng.choice(("bear", "bolt", "a", "e", "of", "eowyn", "dragon", "the"))),
        lambda c: c.update(pips=pick(colors, 1, 2), pip_mode=rng.choice(("any", "all", "none"))),
        lambda c: c.update(pips=pick(colors, 1, 2), pip_mode=rng.choice(("any", "all")), pip_min=2.0),
        lambda c: c.update(set_types=pick(lists["set_types"], 1, 2)),
        lambda c: c.update(set_codes=pick(lists["sets"], 1, 3)),
        lambda c: c.update(lang=""),
        lambda c: c.update(games=pick(["paper", "mtgo", "arena"], 1, 2)),
        lambda c: c.update(released_from=float(rng.randint(1995, 2015)), released_to=float(rng.randint(2015, 2026))),
        lambda c: c.update(content_types=rng.choice(
            [("card", "token"), ("card", "token", "emblem", "art"), ("token",), ("art",), ("emblem", "token")])),
    ]
    battery = list(names)
    for _ in range(170):
        data = {}
        for mutate in rng.sample(dimensions, rng.randint(1, 4)):
            mutate(data)
        battery.append(data)
    # Spec 0287: a format's cards, and Commander's Game Changers (Windows has them among
    # its Product / status choices: ticked alone under Any is Arena's Only, under None its None).
    battery += [
        {"fmt": "commander"}, {"fmt": "commander", "fmt_status": "banned"}, {"fmt": "vintage", "fmt_status": "restricted"},
        {"fmt": "standard", "lang": ""}, {"fmt": "duel", "fmt_status": "restricted"},
        {"fmt": "pauper", "content_types": ("card", "token", "emblem", "art")},
        {"fmt": "commander", "status_properties": ["game_changer"], "status_property_mode": "any"},
        {"fmt": "commander", "status_properties": ["game_changer"], "status_property_mode": "none"},
    ]
    formats = ["commander", "standard", "modern", "legacy", "vintage", "pauper", "oathbreaker", "duel"]
    for _ in range(30):
        data = {"fmt": rng.choice(formats), "fmt_status": rng.choice(("playable", "playable", "banned", "restricted"))}
        for mutate in rng.sample(dimensions, rng.randint(0, 2)):
            mutate(data)
        if rng.random() < 0.3:
            data.update(status_properties=["game_changer"], status_property_mode=rng.choice(("any", "none")))
        battery.append(data)
    return battery


if __name__ == "__main__":
    main()
