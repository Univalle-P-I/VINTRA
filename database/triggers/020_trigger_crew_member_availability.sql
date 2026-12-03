BEGIN;

CREATE OR REPLACE TRIGGER trg_crew_member_availability_audit
AFTER INSERT OR UPDATE OR DELETE ON crew_member_availability
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log();

COMMIT;
