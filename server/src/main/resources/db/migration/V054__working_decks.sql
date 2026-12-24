-- Spec 0272 (Phase 13 P13-03; owner, Decisions 140, 141, 142 and 149) --
-- working decks, kept by the Deck Builder, and Deck Depot decks that change.
--
-- A working deck is every deck a player is building, finished or not. It is
-- never in Deck Depot, never pickable in a room, never shared and never in
-- the Hall: it lives in its own tables, which nothing but the Deck Builder
-- reads (deck/WorkingDecks.kt). It is kept until the player deletes it.

CREATE TABLE working_deck (
    working_deck_id  UUID PRIMARY KEY,
    owner_user_id    UUID        NOT NULL
        REFERENCES app_user (user_id) ON DELETE CASCADE,
    display_name     TEXT        NOT NULL,
    icon             TEXT        NULL,
    -- The Deck Depot deck it came from (Edit), or was put in Deck Depot as;
    -- null for a new deck and for Edit a copy. Deleting that deck leaves the
    -- working deck, with no origin.
    origin_deck_id   UUID        NULL
        REFERENCES imported_deck (deck_id) ON DELETE SET NULL,
    -- That deck's version when the working deck was made from it.
    origin_version   INTEGER     NULL,
    -- Raised by every save: a save carries the revision the page last saw,
    -- and an older one never overwrites a newer one.
    revision         BIGINT      NOT NULL DEFAULT 1,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX working_deck_owner ON working_deck (owner_user_id);
-- One working deck per Deck Depot deck: Edit reopens it.
CREATE UNIQUE INDEX working_deck_origin ON working_deck (origin_deck_id);

-- Its lines, replaced whole by each save (a 100-card deck is a few KB).
CREATE TABLE working_deck_line (
    working_deck_id   UUID     NOT NULL
        REFERENCES working_deck (working_deck_id) ON DELETE CASCADE,
    position          INTEGER  NOT NULL,
    quantity          INTEGER  NOT NULL CHECK (quantity > 0),
    card_name         TEXT     NOT NULL,
    set_code          TEXT     NULL,
    collector_number  TEXT     NULL,
    sideboard         BOOLEAN  NOT NULL DEFAULT FALSE,
    PRIMARY KEY (working_deck_id, position)
);

-- Any card change (main deck or sideboard) raises a Deck Depot deck's version
-- by 1; a new name or icon does not. Every deck starts at version 1.
ALTER TABLE imported_deck ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- A deck the Deck Builder put in Deck Depot came from no package: it has no
-- package checksum. NULL never clashes under (owner, package_sha256), so two
-- built decks with the same cards may both exist (Add as a new deck), and a
-- package sent from the Windows app is never taken for one.
ALTER TABLE imported_deck ALTER COLUMN package_sha256 DROP NOT NULL;

-- The deck version each seat played: a deck's record counts only games played
-- with its current version. Older games read as version 1.
ALTER TABLE match_participant ADD COLUMN deck_version INTEGER NOT NULL DEFAULT 1;

-- The Deck Builder finds a card's printings by its name (the front face's, for
-- a two-faced card): "Add a card by its exact name", and whether any printing
-- of a card has a picture yet (Decision 141 Q4).
CREATE INDEX card_printing_front_name ON card_printing (slot, lower(split_part(name, ' // ', 1)));
