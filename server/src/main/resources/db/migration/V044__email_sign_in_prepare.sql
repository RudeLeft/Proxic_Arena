-- Spec 0154 (owner 2026-12-05) — sign in with an email address; usernames
-- removed. Part 1 of 2, the part that can always run.
--
-- Nothing here can lock anybody out or fail on the data a server holds:
-- it only stops REQUIRING a username, so accounts made from now on (the
-- join page, Admin, arena-admin) have none, and adds the table behind a
-- player's own email change (decision 3). The switch itself is V045,
-- which refuses while any account would block it, and Database.migrate
-- holds it back until Admin's list is empty (EmailSwitch.kt).

ALTER TABLE app_user ALTER COLUMN username DROP NOT NULL;
ALTER TABLE app_user ALTER COLUMN username_normalized DROP NOT NULL;

-- Decision 3: a player's new address takes effect only when they click the
-- link sent to it (one use, one hour); until then nothing changes. Only the
-- SHA-256 of the link's code is kept, as for sessions, invitations and
-- password resets (§3.21). Ended once, by whichever comes first: using it,
-- a newer request, or an administrator changing the address.
CREATE TABLE email_change (
    change_id     UUID        PRIMARY KEY,
    user_id       UUID        NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    new_email     TEXT        NOT NULL,
    token_hash    TEXT        NOT NULL UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL,
    used_at       TIMESTAMPTZ,
    cancelled_at  TIMESTAMPTZ,
    CONSTRAINT email_change_ends_once CHECK (used_at IS NULL OR cancelled_at IS NULL)
);

CREATE INDEX email_change_user_idx ON email_change (user_id, created_at);

-- Decision 2's list, in ONE place: every account that would block the
-- switch, one row per reason (and per other account, for a shared one).
-- Admin reads it (EmailSwitch.blockers) and V045 refuses while it has a
-- row, so the page and the migration cannot disagree about what blocks.
-- Disabled accounts count too: V045's NOT NULL and unique indexes cover
-- every row, not only the active ones. V045 drops it.
CREATE VIEW email_sign_in_blocker AS
SELECT u.user_id, 'NO_EMAIL'::text AS reason, NULL::uuid AS other_user_id
  FROM app_user u
 WHERE u.email IS NULL OR trim(u.email) = ''
UNION ALL
SELECT u.user_id, 'SHARED_EMAIL'::text, o.user_id
  FROM app_user u
  JOIN app_user o ON o.user_id <> u.user_id AND lower(trim(o.email)) = lower(trim(u.email))
 WHERE trim(u.email) <> ''
UNION ALL
SELECT u.user_id, 'SHARED_NAME'::text, o.user_id
  FROM app_user u
  JOIN app_user o ON o.user_id <> u.user_id
                 AND lower(trim(o.display_name)) = lower(trim(u.display_name));
