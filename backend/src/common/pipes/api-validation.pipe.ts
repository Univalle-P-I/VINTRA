import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

interface ApiErrorDetail {
  field: string;
  reason: string;
}

function collectValidationDetails(
  errors: ValidationError[],
  parent = '',
): ApiErrorDetail[] {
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
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La solicitud contiene campos no válidos.',
        details: collectValidationDetails(errors),
      }),
  });
}
