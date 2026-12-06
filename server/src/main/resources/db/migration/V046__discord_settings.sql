-- Spec 0155 Amendment 1 (owner, by prompt, 2026-12-06) — the Discord bot's
-- settings, set in the Admin page's Discord box (Server and Checks) rather
-- than in the server's settings file, so switching Discord on needs no
-- terminal and no restart.
--
-- One row. Once it exists it wins over PROXIC_DISCORD_* in the settings
-- file, which stays as the fallback while the box has never been saved.
-- "Turn Discord off" keeps the row with all three empty, so a key still in
-- the settings file does not come back.
--
-- The bot's key is never stored readable: AES-256-GCM under a key derived
-- from PROXIC_SESSION_SECRET (DiscordSettings.kt), as the email password
-- is. It is never sent back to any page.
CREATE TABLE discord_settings (
    id              INTEGER     PRIMARY KEY CHECK (id = 1),
    token_sealed    BYTEA,
    server_id       TEXT        CHECK (server_id IS NULL OR server_id ~ '^[0-9]{17,20}$'),
    invite_url      TEXT,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by      UUID        REFERENCES app_user (user_id) ON DELETE SET NULL
);
