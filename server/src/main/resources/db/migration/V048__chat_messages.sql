-- Spec 0158 (owner, by prompt, 2026-12-06) — the chat is kept, and you can
-- edit or delete your own messages.
--
-- Until now chat was live only (Phase 5 Amendment 3, spec 0013): nothing
-- stored it, so a page refresh lost it. The owner decided:
--
-- 1. The lobby keeps its LAST 100 MESSAGES (match_id NULL); when a new one
--    arrives the oldest goes (ChatStore trims after each insert).
-- 2. A game's chat (match_id set) is kept as long as the game exists: while
--    it is played and through the 30-minute end screen, then deleted for
--    good by the room sweep (DatabaseChat.sweep). Deleting a game's record
--    (the Admin purge) deletes its chat with it.
-- 3. A deleted message keeps its row so everybody sees "Message deleted"
--    under the sender's name, but its words are gone: text is NULL, and its
--    reactions are deleted with it. The CHECK makes "deleted but the words
--    are still there" impossible.
-- 4. Reactions are kept with their message, one row per person per emoji.
--
-- seq orders the lines (two in the same microsecond keep the order they
-- were stored in). The words are limited to 500 characters by the server;
-- the CHECK is the same limit counted in characters.
CREATE TABLE chat_message (
    message_id  UUID        PRIMARY KEY,
    seq         BIGSERIAL   NOT NULL UNIQUE,
    match_id    UUID        REFERENCES match (match_id) ON DELETE CASCADE,
    user_id     UUID        NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    text        TEXT        CHECK (text IS NULL OR char_length(text) BETWEEN 1 AND 500),
    sent_at     TIMESTAMPTZ NOT NULL,
    edited_at   TIMESTAMPTZ,
    deleted_at  TIMESTAMPTZ,
    CONSTRAINT chat_message_deleted_has_no_text CHECK ((text IS NULL) = (deleted_at IS NOT NULL))
);
CREATE INDEX chat_message_lobby_idx ON chat_message (seq) WHERE match_id IS NULL;
CREATE INDEX chat_message_match_idx ON chat_message (match_id, seq) WHERE match_id IS NOT NULL;

CREATE TABLE chat_reaction (
    message_id  UUID        NOT NULL REFERENCES chat_message (message_id) ON DELETE CASCADE,
    user_id     UUID        NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    emoji       TEXT        NOT NULL,
    reacted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (message_id, user_id, emoji)
);
