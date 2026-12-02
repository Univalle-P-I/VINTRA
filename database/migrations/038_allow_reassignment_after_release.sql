BEGIN;

ALTER TABLE assignment
    DROP CONSTRAINT uq_assignment_schedule_start;

CREATE UNIQUE INDEX uq_assignment_active_schedule_start
    ON assignment (microroute_schedule_id, scheduled_start_at)
    WHERE is_active = TRUE
      AND assignment_status IN ('SCHEDULED', 'IN_PROGRESS');

COMMIT;
