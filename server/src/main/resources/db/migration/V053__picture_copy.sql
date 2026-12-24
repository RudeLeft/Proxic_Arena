-- Spec 0269 (Phase 13 P13-02; owner, Decisions 140, 141, 143 and 146) -- the
-- picture copy: Arena's own copy of every printing's picture, made once from
-- Scryfall's PNG and art crop (AGENTS CARD-002, CARD-003).
--
-- The pictures live in the picture store with every other card picture
-- (art_asset, content-addressed, one address each: spec 0052), so a deck
-- built from the copy shares them and the weekly clean-up counts them as
-- used. A picture Scryfall replaces leaves this table; once no deck uses it
-- either, the clean-up deletes it after its usual 30 days.

-- One row per printing face that has its own picture (face 0: the front, or
-- the whole card; face 1: the back of a two-faced card with two pictures).
CREATE TABLE card_picture (
    printing_id   UUID NOT NULL,
    face          SMALLINT NOT NULL CHECK (face >= 0),
    -- The close-up (WebP 90, the PNG's own size and see-through corners); its
    -- table picture (WebP 80, 384 wide) is the store's table copy of it.
    full_sha256   CHAR(64) NOT NULL REFERENCES art_asset (content_sha256),
    -- The art crop (WebP 80); null when Scryfall has none for the face.
    crop_sha256   CHAR(64) REFERENCES art_asset (content_sha256),
    -- Scryfall's PNG address for the printing's front (with its picture date):
    -- a different one in the card list means Scryfall replaced the picture.
    source        TEXT NOT NULL,
    -- The three pictures' bytes together, for "GB used".
    byte_size     BIGINT NOT NULL,
    copied_at     TIMESTAMPTZ NOT NULL,
    -- FILL (the background job) or LOOK (someone opened it before the job got there).
    copied_by     TEXT NOT NULL CHECK (copied_by IN ('FILL', 'LOOK')),
    PRIMARY KEY (printing_id, face)
);

CREATE INDEX card_picture_full ON card_picture (full_sha256);
CREATE INDEX card_picture_crop ON card_picture (crop_sha256);
CREATE INDEX card_picture_look ON card_picture (copied_at) WHERE copied_by = 'LOOK';

-- A deck line names its printing by set and number: finding it in the list.
CREATE INDEX card_printing_set_number ON card_printing (slot, set_code, collector_number);

-- One row: whether the copy is stopped and why, whether the first fill has
-- finished, and what the last top-up copied (the Admin page's lines).
CREATE TABLE picture_copy_state (
    id                    SMALLINT PRIMARY KEY CHECK (id = 1),
    -- ADMIN (Stop) or DISK_FLOOR (free space under the floor); null: not stopped.
    stopped_by            TEXT CHECK (stopped_by IN ('ADMIN', 'DISK_FLOOR')),
    stopped_at            TIMESTAMPTZ,
    -- Free bytes on the data disk when it stopped on the floor.
    free_at_stop          BIGINT,
    -- When a run first found nothing left to copy: the first fill is done.
    fill_done_at          TIMESTAMPTZ,
    -- The last top-up (a run after the first fill): the card list it followed
    -- (Scryfall's date for it), and the new printings and replaced pictures it copied.
    topup_list_date       TEXT,
    topup_at              TIMESTAMPTZ,
    topup_new             INTEGER,
    topup_replaced        INTEGER
);

INSERT INTO picture_copy_state (id) VALUES (1);
