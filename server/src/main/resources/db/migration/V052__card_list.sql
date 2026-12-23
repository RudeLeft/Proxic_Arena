-- Spec 0268 (Phase 13 P13-01; owner, Decisions 137 and 143) -- the server's
-- copy of Scryfall's card list, for search and deck building only (AGENTS
-- CARD-001): it names cards, printings and pictures, and nothing in a game,
-- a deck check or a refusal reads it. The engine decides what is playable.
--
-- Two slots. The live list is in one; the next one is filled in the other,
-- checked, and then switched to by changing card_list_state.live_slot, one
-- row in one step (cards/CardListStore.kt). The old slot is emptied after
-- the switch. Each slot is its own partition, so emptying one is a TRUNCATE
-- of that partition and never touches the live one. A later schema change
-- alters these tables in place (a migration), never by emptying them.

CREATE TABLE card_printing (
    slot                SMALLINT NOT NULL CHECK (slot IN (1, 2)),
    -- Scryfall's own ids.
    id                  UUID NOT NULL,
    oracle_id           UUID,
    name                TEXT NOT NULL,
    -- The name with case, accents and joined letters folded: "eowyn" finds Éowyn.
    name_search         TEXT NOT NULL,
    mana_cost           TEXT NOT NULL,
    cmc                 DOUBLE PRECISION NOT NULL,
    -- The whole type line (every face's, when only the faces carry one), and Scryfall's own.
    type_line           TEXT NOT NULL,
    raw_type_line       TEXT NOT NULL,
    oracle_text         TEXT NOT NULL,
    -- Every face's rules text, punctuation and spacing folded, for matching typed words.
    oracle_text_search  TEXT NOT NULL,
    -- Comma-joined colour letters, as Scryfall lists them (identity and produced mana sorted).
    colors              TEXT NOT NULL,
    color_identity      TEXT NOT NULL,
    produced_mana       TEXT NOT NULL,
    color_indicator     TEXT NOT NULL,
    power               TEXT,
    toughness           TEXT,
    loyalty             TEXT,
    defense             TEXT,
    rarity              TEXT,
    set_code            TEXT NOT NULL,
    set_name            TEXT,
    set_type            TEXT,
    collector_number    TEXT NOT NULL,
    lang                TEXT NOT NULL,
    released_at         TEXT,
    paper               BOOLEAN NOT NULL,
    games               TEXT NOT NULL,
    promo               BOOLEAN NOT NULL,
    promo_types         JSONB NOT NULL,
    frame_effects       JSONB NOT NULL,
    frame               TEXT,
    border_color        TEXT,
    finishes            JSONB NOT NULL,
    artist              TEXT NOT NULL,
    reserved            BOOLEAN NOT NULL,
    full_art            BOOLEAN NOT NULL,
    game_changer        BOOLEAN NOT NULL,
    security_stamp      TEXT,
    -- Set-wide: a set any of whose printings Scryfall marks as a crossover.
    universes_beyond    BOOLEAN NOT NULL DEFAULT FALSE,
    -- Scryfall's picture state ("missing" and "placeholder" are no picture, Decision 141).
    image_status        TEXT,
    image_small         TEXT,
    image_normal        TEXT,
    image_png           TEXT,
    image_art_crop      TEXT,
    legalities          JSONB NOT NULL,
    keywords            JSONB NOT NULL,
    related_parts       JSONB NOT NULL,
    card_faces          JSONB NOT NULL,
    layout              TEXT,
    -- card, token, emblem or art (Art Series and theme front cards), from the layout.
    content_kind        TEXT NOT NULL,
    -- W=1 U=2 B=4 R=8 G=16 C=32.
    colors_mask         SMALLINT NOT NULL,
    identity_mask       SMALLINT NOT NULL,
    produced_mask       SMALLINT NOT NULL,
    -- 1 two or more faces, 2 hybrid mana, 4 Phyrexian mana, 8 X in the cost,
    -- 16 a * in power or toughness, 32 power above toughness, 64 a colour indicator.
    trait_flags         INTEGER NOT NULL,
    -- Coloured mana symbols in the cost, over both faces; a hybrid counts for both colours.
    pips_w              SMALLINT NOT NULL,
    pips_u              SMALLINT NOT NULL,
    pips_b              SMALLINT NOT NULL,
    pips_r              SMALLINT NOT NULL,
    pips_g              SMALLINT NOT NULL,
    pips_c              SMALLINT NOT NULL,
    -- The second face of a two-faced card, so a search can match either face.
    -- back_mana_cost is empty when mana_cost already holds "A // B".
    back_mana_cost      TEXT NOT NULL,
    back_power          TEXT,
    back_toughness      TEXT,
    back_loyalty        TEXT,
    back_defense        TEXT,
    -- NULL: no back face; '': a colourless one.
    back_colors         TEXT,
    back_colors_mask    SMALLINT,
    PRIMARY KEY (slot, id)
) PARTITION BY LIST (slot);

CREATE TABLE card_printing_1 PARTITION OF card_printing FOR VALUES IN (1);
CREATE TABLE card_printing_2 PARTITION OF card_printing FOR VALUES IN (2);

-- Scryfall's catalogs (card types, every subtype list, keyword abilities and
-- actions, ability words) and the supertypes read from the Comprehensive
-- Rules, kept with the list they came with.
CREATE TABLE card_catalog (
    slot      SMALLINT NOT NULL CHECK (slot IN (1, 2)),
    catalog   TEXT NOT NULL,
    position  INTEGER NOT NULL,
    value     TEXT NOT NULL,
    PRIMARY KEY (slot, catalog, position)
);

-- One row: which slot is live, what that list is, and how the last check went.
CREATE TABLE card_list_state (
    id                    SMALLINT PRIMARY KEY CHECK (id = 1),
    live_slot             SMALLINT CHECK (live_slot IN (1, 2)),
    -- Scryfall's date for the bulk file the live list came from (its updated_at, as given).
    scryfall_date         TEXT,
    switched_at           TIMESTAMPTZ,
    printings             INTEGER,
    cards                 INTEGER,
    tokens                INTEGER,
    emblems               INTEGER,
    art_series            INTEGER,
    -- The Comprehensive Rules' effective date the supertypes were read from.
    rules_date            TEXT,
    last_download_at      TIMESTAMPTZ,
    last_check_at         TIMESTAMPTZ,
    -- NEW_LIST, UNCHANGED, NOT_YET (a new file, but one was fetched under a day ago) or FAILED.
    last_check            TEXT,
    -- Plain words: why the last check failed, or what a new list lacks (the supertypes kept).
    last_problem          TEXT,
    -- The first failed check since the last good one (null while checks go fine), and the latest:
    -- the Admin page's "failed 3 days running" and its red dot.
    failing_since         TIMESTAMPTZ,
    failed_at             TIMESTAMPTZ
);

INSERT INTO card_list_state (id) VALUES (1);
