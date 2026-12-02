BEGIN;

CREATE TABLE staff_availability_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_id UUID,
    actor_id UUID,
    action audit_action NOT NULL,
    old JSONB,
    new JSONB,
    request_ip INET,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_staff_availability_log_entity
        FOREIGN KEY (entity_id) REFERENCES staff_availability (id) ON DELETE SET NULL,
    CONSTRAINT fk_staff_availability_log_actor
        FOREIGN KEY (actor_id) REFERENCES user_account (id) ON DELETE SET NULL
);

CREATE INDEX idx_staff_availability_log_entity_id
    ON staff_availability_log (entity_id);
CREATE INDEX idx_staff_availability_log_actor_id
    ON staff_availability_log (actor_id);
CREATE INDEX idx_staff_availability_log_created_at
    ON staff_availability_log (created_at);

COMMIT;
