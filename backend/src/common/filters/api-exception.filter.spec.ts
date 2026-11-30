import { HttpException, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiExceptionFilter } from './api-exception.filter';

function createContext(
  path = '/api/v1/resources',
  headers: Record<string, string> = {},
) {
  const request = { path, headers } as unknown as Request;
  const response = {
    setHeader: jest.fn(),
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);

  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return { host, response };
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  it.each([
    [HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR'],
    [HttpStatus.UNAUTHORIZED, 'AUTHENTICATION_REQUIRED'],
    [HttpStatus.FORBIDDEN, 'FORBIDDEN'],
    [HttpStatus.NOT_FOUND, 'NOT_FOUND'],
    [HttpStatus.CONFLICT, 'CONFLICT'],
    [HttpStatus.METHOD_NOT_ALLOWED, 'REQUEST_ERROR'],
    [HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR'],
  ])('normalizes HTTP %i as %s', (status, code) => {
    const { host, response } = createContext('/api/v1/resources', {
      'x-request-id': 'client-request.42',
    });
    const exception = new HttpException('internal details', status);

    filter.catch(exception, host);

    expect(response.setHeader).toHaveBeenCalledWith(
      'X-Request-Id',
      'client-request.42',
    );
    expect(response.status).toHaveBeenCalledWith(
      status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? HttpStatus.INTERNAL_SERVER_ERROR
        : status,
    );
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code,
        details: [],
        requestId: 'client-request.42',
      }),
    );
    expect(JSON.stringify(response.json.mock.calls[0])).not.toContain(
      'internal details',
    );
  });

  it('retains structured validation details and replaces an invalid request id', () => {
    const { host, response } = createContext('/api/v1/resources', {
      'x-request-id': 'contains spaces',
    });
    const exception = new HttpException(
      {
        message: 'La solicitud contiene campos no válidos.',
        details: [
          { field: 'plate', reason: 'Formato inválido.' },
          { field: 7, reason: 'Campo inválido.' },
        ],
      },
      HttpStatus.BAD_REQUEST,
    );

    filter.catch(exception, host);

    const body = response.json.mock.calls[0][0];
    expect(body).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'plate', reason: 'Formato inválido.' }],
    });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.setHeader).toHaveBeenCalledWith(
      'X-Request-Id',
      body.requestId,
    );
  });

  it('maps parser errors with a client status to a request error', () => {
    const { host, response } = createContext();

    filter.catch({ status: 415, message: 'untrusted parser message' }, host);

    expect(response.status).toHaveBeenCalledWith(415);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'REQUEST_ERROR', details: [] }),
    );
  });

  it('converts unknown exceptions to a generic internal error', () => {
    const { host, response } = createContext();

    filter.catch(new Error('database password must not leak'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        message: 'Error interno del servidor.',
      }),
    );
  });

  it('preserves the database readiness response for its infrastructure consumer', () => {
    const body = { status: 'error', database: 'disconnected' };
    const { host, response } = createContext('/health/db');

    filter.catch(
      new HttpException(body, HttpStatus.INTERNAL_SERVER_ERROR),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(body);
    expect(response.setHeader).not.toHaveBeenCalled();
  });
});
