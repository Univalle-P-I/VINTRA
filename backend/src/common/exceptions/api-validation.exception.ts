import { BadRequestException } from '@nestjs/common';

export interface ApiValidationDetail {
  field: string;
  reason: string;
}

const DEFAULT_MESSAGE = 'La solicitud contiene campos no válidos.';

/** Crea un 400 con detalles seguros para la respuesta pública de la API. */
export function createApiValidationException(
  details: ApiValidationDetail[],
  message = DEFAULT_MESSAGE,
): BadRequestException {
  return new BadRequestException({
    code: 'VALIDATION_ERROR',
    message,
    details,
  });
}
