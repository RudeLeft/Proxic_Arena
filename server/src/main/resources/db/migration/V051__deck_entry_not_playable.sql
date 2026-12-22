-- Spec 0259 item 9 (owner 2026-12-21, Phase 12 Decision 125, Canvas 57 S17 A)
-- -- the deck check, marked in Deck Depot. The Lobby's deck check
-- (room/MatchPreflight.kt) asks the rules engine to build the deck; the cards
-- it could not build are marked here, line by line, and Deck Depot shows the
-- mark ("NOT PLAYABLE YET") with the deck. Written by each answered check,
-- so a later check that builds the card clears it. Import never sets it: a
-- deck with a card the engine does not know is refused at import.
ALTER TABLE deck_entry ADD COLUMN not_playable BOOLEAN NOT NULL DEFAULT FALSE;
