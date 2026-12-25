-- Spec 0284 (Phase 13 P13-11; owner, Decision 161) -- the Deck Builder's deck
-- tabs: a working deck's place among the player's open tabs, or null while it
-- is put away. Kept with the account, so the tabs are there next time.
ALTER TABLE working_deck ADD COLUMN tab_position INTEGER NULL;
