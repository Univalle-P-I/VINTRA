BEGIN;

CREATE OR REPLACE TRIGGER trg_driver_availability_audit
AFTER INSERT OR UPDATE OR DELETE ON driver_availability
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log();

COMMIT;
