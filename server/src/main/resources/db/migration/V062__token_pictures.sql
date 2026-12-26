-- Spec 0294 (Phase 13 step 15; owner, Decision 169 Q8) -- the picture a player
-- picked for a token a working deck brings: one printing for each token's
-- name, as a game matches tokens by name (ARN-013). No row: Arena picks one.
CREATE TABLE working_deck_token (
    working_deck_id  UUID NOT NULL REFERENCES working_deck (working_deck_id) ON DELETE CASCADE,
    token_name       TEXT NOT NULL,
    set_code         TEXT NOT NULL,
    collector_number TEXT NOT NULL
);

CREATE UNIQUE INDEX working_deck_token_name ON working_deck_token (working_deck_id, lower(token_name));
