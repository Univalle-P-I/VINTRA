import { createApiValidationException } from '../common/exceptions/api-validation.exception';

const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';

/** Mensajes para las restricciones definidas en las migraciones 015 y 016. */
const CONSTRAINT_DETAILS: Record<string, { field: string; reason: string }> = {
  fk_driver_user_account: {
    field: 'userAccountId',
    reason: 'La cuenta de usuario indicada no existe.',
  },
  fk_driver_crew: {
    field: 'crewId',
    reason: 'La cuadrilla indicada no existe.',
  },
  fk_crew_member_crew: {
    field: 'crewId',
    reason: 'La cuadrilla indicada no existe.',
  },
  ck_driver_dates: {
    field: 'endedAt',
    reason: 'La fecha de fin no puede ser anterior a la de inicio.',
  },
};

type PostgresError = { code?: string; constraint?: string };

/**
 * Convierte una violación de restricción de PostgreSQL en un error 400 con un
 * mensaje claro. Cualquier otro error se devuelve sin cambios.
 */
export function translateDatabaseError(error: unknown): unknown {
  const driverError = (error as { driverError?: PostgresError } | null)
    ?.driverError;
  const detail = driverError?.constraint
    ? CONSTRAINT_DETAILS[driverError.constraint]
    : undefined;
  const isKnownViolation =
    driverError?.code === FOREIGN_KEY_VIOLATION ||
    driverError?.code === CHECK_VIOLATION;

  return detail && isKnownViolation
    ? createApiValidationException([detail], detail.reason)
    : error;
}
