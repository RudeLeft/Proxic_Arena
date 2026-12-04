-- Spec 0144 (owner 2026-12-04, "Yes, keep it") -- the last time each player
-- was on the site, kept with the account so it is never lost.
--
-- "Last seen" is worked out from session activity (user_session.last_active_at)
-- and sign-ins (sign_in_event). Both are cleared after about five weeks
-- (Sessions.purgeExpiredSessions, SignInLog.purge), after which a player away
-- that long read "Offline" in the Lobby and "Never signed in" in Admin. The
-- purges now fold the time they are about to delete into this column first
-- (auth/LastSeen.kt); readers take the latest of the three.
--
-- NULL: nothing has been cleared for this account yet (or it never signed in).
ALTER TABLE app_user ADD COLUMN last_seen_at TIMESTAMPTZ;

-- What is still on record today, so nothing already known is lost.
UPDATE app_user u
   SET last_seen_at = GREATEST(
       (SELECT max(s.last_active_at) FROM user_session s WHERE s.user_id = u.user_id),
       (SELECT max(e.at) FROM sign_in_event e
         WHERE e.user_id = u.user_id AND e.kind = 'SIGNED_IN'));
