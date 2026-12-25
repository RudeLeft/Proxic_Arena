-- Spec 0289 (Phase 13 P13-02a; owner, Decision 141 Q5 and Decision 167) --
-- every Deck Depot deck's pictures replaced once by the picture copy's own.

-- One row while there is something to say: the last check of the decks, the
-- replacing it led to, and how that ended. No row: not checked yet.
CREATE TABLE deck_picture_job (
    id            SMALLINT PRIMARY KEY CHECK (id = 1),
    state         TEXT NOT NULL CHECK (state IN ('CHECKED', 'WORKING', 'STOPPED', 'DONE')),
    -- When the decks were checked, or (DONE) when the last one was finished.
    at            TIMESTAMPTZ NOT NULL,
    -- Decks that could not be changed: STOPPED with these left to try again.
    problem       TEXT
);

-- What the check found for each deck; once the deck is done, what was done.
CREATE TABLE deck_picture_deck (
    deck_id       UUID PRIMARY KEY REFERENCES imported_deck (deck_id) ON DELETE CASCADE,
    pictures      INTEGER NOT NULL,
    replaced      INTEGER NOT NULL,
    swapped       INTEGER NOT NULL,
    notes         TEXT[] NOT NULL,
    done_at       TIMESTAMPTZ
);

-- The backup: each place in a deck whose picture was replaced, and what it
-- held. A picture named here is kept on disk (PictureCleanup) until the
-- administrator deletes the old pictures or puts them back.
CREATE TABLE deck_picture_old (
    deck_id       UUID NOT NULL REFERENCES imported_deck (deck_id) ON DELETE CASCADE,
    place         TEXT NOT NULL CHECK (place IN ('ENTRY', 'FACE', 'CROP', 'TOKEN')),
    -- ENTRY and TOKEN: the line number. FACE and CROP: the name it is filed under.
    key           TEXT NOT NULL,
    -- Null: the place had no picture (put back, it has none again).
    old_sha256    CHAR(64) REFERENCES art_asset (content_sha256),
    new_sha256    CHAR(64) NOT NULL,
    -- A line whose printing changed: the line as it was; null otherwise.
    old_line      JSONB,
    PRIMARY KEY (deck_id, place, key)
);

CREATE INDEX deck_picture_old_picture ON deck_picture_old (old_sha256);
