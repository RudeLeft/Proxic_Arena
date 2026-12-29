-- Phase 15 database tidy (the owner's choice). Index-only; no data changes,
-- and no column is dropped.

-- Drop three indexes that only repeat an index a UNIQUE constraint already
-- builds. Each cost a write on every insert and helped no read, because the
-- unique index serves the same column as its leftmost key.
--   user_session_token_idx     -> UNIQUE (token_sha256)              (V003)
--   deck_entry_deck_idx        -> UNIQUE (deck_id, line_number)      (V002)
--   imported_deck_owner_idx    -> UNIQUE (owner_user_id, package_sha256) (V005)
DROP INDEX IF EXISTS user_session_token_idx;
DROP INDEX IF EXISTS deck_entry_deck_idx;
DROP INDEX IF EXISTS imported_deck_owner_idx;

-- Add the index behind "last seen", which runs max(at) for one user on every
-- lobby connect. sign_in_event had only (at); this serves (user_id, at).
CREATE INDEX sign_in_event_user_at_idx ON sign_in_event (user_id, at);

-- match_participant.user_id is looked up on each game connect and chat message
-- (GameChat, MatchStore) with no index beginning with that column.
CREATE INDEX match_participant_user_idx ON match_participant (user_id);
