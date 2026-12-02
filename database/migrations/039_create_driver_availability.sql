BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE driver_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    is_available BOOLEAN NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_driver_availability_driver
        FOREIGN KEY (driver_id) REFERENCES driver (id) ON DELETE CASCADE,
    CONSTRAINT ck_driver_availability_range CHECK (end_at > start_at),
    CONSTRAINT ex_driver_availability_no_overlap
        EXCLUDE USING gist (
            driver_id WITH =,
            tstzrange(start_at, end_at, '[)') WITH &&
        )
);

CREATE INDEX idx_driver_availability_driver_start
    ON driver_availability (driver_id, start_at);

CREATE TABLE driver_availability_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_id UUID,
    actor_id UUID,
    action audit_action NOT NULL,
    old JSONB,
    new JSONB,
    request_ip INET,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_driver_availability_log_entity
        FOREIGN KEY (entity_id) REFERENCES driver_availability (id) ON DELETE SET NULL,
    CONSTRAINT fk_driver_availability_log_actor
        FOREIGN KEY (actor_id) REFERENCES user_account (id) ON DELETE SET NULL
);

CREATE INDEX idx_driver_availability_log_entity_id
    ON driver_availability_log (entity_id);
CREATE INDEX idx_driver_availability_log_actor_id
    ON driver_availability_log (actor_id);
CREATE INDEX idx_driver_availability_log_created_at
    ON driver_availability_log (created_at);

COMMIT;
