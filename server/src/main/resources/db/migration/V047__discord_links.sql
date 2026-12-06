-- Spec 0156 (owner, by prompt, 2026-12-06) — Link Discord, and the bot
-- moving a linked player into their table's voice when they click Join voice.
--
-- 1. Admin's Discord box gets one more field, the Discord app's Client
--    Secret, sealed as the bot's key is (AES-256-GCM under a key derived from
--    PROXIC_SESSION_SECRET, its own purpose; DiscordSettings.kt) and never
--    sent back to any page.
-- 2. One row per linked player: the Discord account's number, to know whom
--    to move, and its name and picture for the player's own Account page
--    (never shown to anybody else). No OAuth token is kept. One Discord
--    account is linked to at most one Arena account. Unlink deletes the row;
--    deleting the account deletes it too.
ALTER TABLE discord_settings ADD COLUMN client_secret_sealed BYTEA;

CREATE TABLE discord_link (
    user_id          UUID        PRIMARY KEY REFERENCES app_user (user_id) ON DELETE CASCADE,
    discord_user_id  TEXT        NOT NULL UNIQUE CHECK (discord_user_id ~ '^[0-9]{15,22}$'),
    discord_name     TEXT        NOT NULL,
    discord_avatar   TEXT,
    linked_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
