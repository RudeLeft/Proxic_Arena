-- Spec 0148 (owner 2026-12-04) — Admin → Reports, "Email new reports":
-- every active administrator with an address is emailed each new report.
-- On by default: no row means on. One row at most, written when an
-- administrator switches it, so the choice survives a restart.
CREATE TABLE report_email_switch (
    id          INT         PRIMARY KEY CHECK (id = 1),
    email_on    BOOLEAN     NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by  UUID
        REFERENCES app_user (user_id) ON DELETE SET NULL
);
