-- Spec 0286 (Phase 13 P13-13; owner, Decision 163) -- the Deck Builder's List:
-- a player's columns, in order, each with its width, as JSON; null while they
-- have the starting ones. Kept with the account, so they are the same on every
-- computer.
ALTER TABLE app_user ADD COLUMN list_columns TEXT NULL;
