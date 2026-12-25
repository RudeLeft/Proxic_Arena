-- Spec 0287 (Phase 13 P13-14; owner, Decision 164) -- the format a working
-- deck is built for, by Scryfall's key ("commander"), or null for any format.
-- It is for playing the deck elsewhere: every Arena game is Open Format.
ALTER TABLE working_deck ADD COLUMN format TEXT NULL;
