import { ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { createApiValidationException } from '../exceptions/api-validation.exception';
import type { ApiValidationDetail } from '../exceptions/api-validation.exception';

function collectValidationDetails(
  errors: ValidationError[],
  parent = '',
): ApiValidationDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const current = error.constraints
      ? [{ field, reason: 'El valor no cumple las reglas de validación.' }]
      : [];

    return [
      ...current,
      ...collectValidationDetails(error.children ?? [], field),
    ];
  });
}

export function createApiValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    exceptionFactory: (errors) =>
      createApiValidationException(collectValidationDetails(errors)),
  });
}
