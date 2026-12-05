import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'REQUEST_ERROR'
  | 'INTERNAL_ERROR';

interface ApiErrorDetail {
  field: string;
  reason: string;
}

interface RequestWithId extends Request {
  requestId?: string;
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getRequestId(request: RequestWithId): string {
  const header = request.headers['x-request-id'];
  const candidate =
    request.requestId ?? (Array.isArray(header) ? header[0] : header);
  return typeof candidate === 'string' && REQUEST_ID_PATTERN.test(candidate)
    ? candidate
    : randomUUID();
}

function getErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION_ERROR';
    case HttpStatus.UNAUTHORIZED:
      return 'AUTHENTICATION_REQUIRED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'REQUEST_ERROR';
    default:
      return status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? 'INTERNAL_ERROR'
        : 'REQUEST_ERROR';
  }
}

function getMessage(code: ApiErrorCode): string {
  switch (code) {
    case 'VALIDATION_ERROR':
      return 'La solicitud contiene campos no válidos.';
    case 'AUTHENTICATION_REQUIRED':
      return 'Se requiere autenticación válida.';
    case 'FORBIDDEN':
      return 'No tienes permisos para realizar esta operación.';
    case 'NOT_FOUND':
      return 'El recurso solicitado no existe o no está disponible.';
    case 'CONFLICT':
      return 'La solicitud entra en conflicto con el estado actual.';
    case 'REQUEST_ERROR':
      return 'La solicitud no pudo procesarse.';
    default:
      return 'Error interno del servidor.';
  }
}

function getDetails(response: unknown): ApiErrorDetail[] {
  if (!isRecord(response) || !Array.isArray(response.details)) {
    return [];
  }

  return response.details.filter(
    (detail): detail is ApiErrorDetail =>
      isRecord(detail) &&
      typeof detail.field === 'string' &&
      typeof detail.reason === 'string',
  );
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<Response>();

    const candidateStatus = isRecord(exception)
      ? (exception.statusCode ?? exception.status)
      : undefined;
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : typeof candidateStatus === 'number' &&
            candidateStatus >= HttpStatus.BAD_REQUEST &&
            candidateStatus < HttpStatus.INTERNAL_SERVER_ERROR
          ? candidateStatus
          : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;

    // El chequeo de readiness tiene un consumidor propio y mantiene su
    // respuesta pequeña para no filtrar detalles de PostgreSQL.
    if (
      request.path === '/health/db' &&
      status === HttpStatus.INTERNAL_SERVER_ERROR
    ) {
      response.status(status).json(exceptionResponse);
      return;
    }

    const requestId = getRequestId(request);
    response.setHeader('X-Request-Id', requestId);
    const code = getErrorCode(status);
    const statusCode =
      code === 'INTERNAL_ERROR' ? HttpStatus.INTERNAL_SERVER_ERROR : status;

    response.status(statusCode).json({
      statusCode,
      code,
      message: getMessage(code),
      details: getDetails(exceptionResponse),
      requestId,
    });
  }
}
