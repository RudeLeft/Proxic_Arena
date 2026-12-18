-- Spec 0233 (owner 2026-12-18) -- words when a picture fails, outside the
-- game too. The Deck Depot shows a card's name, type line and rules text in
-- its picture's place when the picture does not load, as the game does
-- (spec 0230). The server owns no card database (ARCH-001): Forge answers
-- the type line and rules text with each resolved card at import, and they
-- are kept on the deck line here.
ALTER TABLE deck_entry ADD COLUMN type_line TEXT NULL;
ALTER TABLE deck_entry ADD COLUMN rules_text TEXT NULL;

-- Whether Forge has been asked for this deck's words. Every deck imported
-- before this is asked once, in the background (DeckCategoryFill), as
-- spec 0008 asked for its faces.
ALTER TABLE imported_deck ADD COLUMN words_checked BOOLEAN NOT NULL DEFAULT FALSE;
