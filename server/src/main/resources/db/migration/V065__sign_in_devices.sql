-- Where a sign-in was made, for the Account page's "Where You're Signed In"
-- (the owner's choice): the kind of device and the browser's name, read from
-- what the browser says of itself when somebody signs in. The browser's own
-- words are never kept. Null: signed in before this, or a browser that says
-- nothing known.
ALTER TABLE user_session
    ADD COLUMN device  TEXT
        CONSTRAINT user_session_device_known CHECK (device IN
            ('WINDOWS', 'MAC', 'LINUX', 'ANDROID_PHONE', 'ANDROID_TABLET', 'IPHONE', 'IPAD')),
    ADD COLUMN browser TEXT;
