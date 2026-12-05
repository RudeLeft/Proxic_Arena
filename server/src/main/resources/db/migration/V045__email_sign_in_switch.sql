-- Spec 0154 (owner 2026-12-05) — sign in with an email address; usernames
-- removed. Part 2 of 2: THE SWITCH.
--
-- Decision 2: it refuses to run while any account has no email, shares
-- an email with another, or shares a display name with another (V044's
-- email_sign_in_blocker), so nobody is locked out by it. A refusal raises
-- before anything is changed; PostgreSQL runs a migration in one
-- transaction, so the database is left exactly as it was and Flyway
-- records nothing (DatabaseSwitchTest proves both). In normal running it
-- never gets that far: Database.migrate checks the same view first and
-- holds this migration back while the list has a row, so the server
-- still starts and Admin shows the list (EmailSwitch.kt).
DO $$
DECLARE
    problems TEXT;
BEGIN
    SELECT string_agg(DISTINCT u.display_name || ' (' ||
               CASE b.reason
                   WHEN 'NO_EMAIL' THEN 'no email'
                   WHEN 'SHARED_EMAIL' THEN 'shares an email'
                   ELSE 'shares a display name'
               END || ')', ', ')
      INTO problems
      FROM email_sign_in_blocker b
      JOIN app_user u ON u.user_id = b.user_id;
    IF problems IS NOT NULL THEN
        RAISE EXCEPTION 'Email sign-in was not switched on. Fix these accounts on the Admin page first: %', problems;
    END IF;
END $$;

-- Emails are kept trimmed and in lower case (Emails.normalize), so the
-- unique index and sign-in compare like with like.
UPDATE app_user SET email = lower(trim(email)) WHERE email <> lower(trim(email));
ALTER TABLE app_user ALTER COLUMN email SET NOT NULL;
ALTER TABLE app_user ADD CONSTRAINT app_user_email_normalized
    CHECK (email = lower(trim(email)) AND length(email) > 0);
CREATE UNIQUE INDEX app_user_email_key ON app_user (email);

-- Decision 1: no two accounts share a display name, capitals and the
-- spaces round it ignored.
CREATE UNIQUE INDEX app_user_display_name_key ON app_user (lower(trim(display_name)));

-- Decision 4 ("B: Rewrite to emails"): Admin's sign-in activity and the
-- action history name the account by its email from now on, old rows
-- included. A row naming no account that exists keeps its text.
UPDATE sign_in_event e
   SET username = u.email
  FROM app_user u
 WHERE u.username_normalized = e.username;

-- Only the actions whose target is an account: the others name a room id,
-- an invitation, "email", "belt" or "server", which a username could equal.
UPDATE admin_action a
   SET target = u.email
  FROM app_user u
 WHERE u.username_normalized = lower(a.target)
   AND a.action IN ('CREATE_ACCOUNT', 'DISABLE_ACCOUNT', 'ENABLE_ACCOUNT', 'MAKE_ADMIN', 'MAKE_PLAYER',
                    'RESET_PASSWORD', 'SIGN_OUT_EVERYWHERE', 'PASSWORD_RESET_SENT', 'EMAIL_CHANGED',
                    'COMPUTER_REMOVED', 'DISPLAY_NAME_CHANGED');

-- The usernames themselves, gone (the owner: "purge all existing players
-- users names"). Their unique constraint and checks go with them.
DROP VIEW email_sign_in_blocker;
ALTER TABLE app_user DROP COLUMN username;
ALTER TABLE app_user DROP COLUMN username_normalized;
