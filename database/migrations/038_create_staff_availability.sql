BEGIN;

CREATE TABLE staff_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID,
    crew_member_id UUID,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    is_available BOOLEAN NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_staff_availability_driver
        FOREIGN KEY (driver_id) REFERENCES driver (id) ON DELETE CASCADE,
    CONSTRAINT fk_staff_availability_crew_member
        FOREIGN KEY (crew_member_id) REFERENCES crew_member (id) ON DELETE CASCADE,
    CONSTRAINT ck_staff_availability_owner
        CHECK ((driver_id IS NOT NULL) <> (crew_member_id IS NOT NULL)),
    CONSTRAINT ck_staff_availability_range CHECK (end_at > start_at)
);

CREATE INDEX idx_staff_availability_driver_window
    ON staff_availability (driver_id, start_at, end_at)
    WHERE driver_id IS NOT NULL;
CREATE INDEX idx_staff_availability_crew_member_window
    ON staff_availability (crew_member_id, start_at, end_at)
    WHERE crew_member_id IS NOT NULL;

COMMIT;
