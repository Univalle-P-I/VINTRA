BEGIN;

CREATE OR REPLACE FUNCTION fn_prevent_staff_availability_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF (
            NEW.driver_id IS DISTINCT FROM OLD.driver_id
            OR NEW.crew_member_id IS DISTINCT FROM OLD.crew_member_id
        ) THEN
            RAISE EXCEPTION USING
                ERRCODE = '23514',
                CONSTRAINT = 'ck_staff_availability_owner_immutable',
                MESSAGE = 'The owner of a staff availability window is immutable';
        END IF;
    END IF;

    IF NEW.driver_id IS NOT NULL THEN
        PERFORM id
        FROM driver
        WHERE id = NEW.driver_id
        FOR UPDATE;
    ELSE
        PERFORM id
        FROM crew_member
        WHERE id = NEW.crew_member_id
        FOR UPDATE;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM staff_availability existing
        WHERE (
            (NEW.driver_id IS NOT NULL AND existing.driver_id = NEW.driver_id)
            OR (
                NEW.crew_member_id IS NOT NULL
                AND existing.crew_member_id = NEW.crew_member_id
            )
        )
          AND existing.id IS DISTINCT FROM NEW.id
          AND existing.start_at < NEW.end_at
          AND existing.end_at > NEW.start_at
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23P01',
            CONSTRAINT = 'ex_staff_availability_no_overlap',
            MESSAGE = 'Staff availability windows may not overlap';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_staff_availability_no_overlap
BEFORE INSERT OR UPDATE ON staff_availability
FOR EACH ROW
EXECUTE FUNCTION fn_prevent_staff_availability_overlap();

CREATE OR REPLACE TRIGGER trg_staff_availability_audit
AFTER INSERT OR UPDATE OR DELETE ON staff_availability
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log();

COMMIT;
