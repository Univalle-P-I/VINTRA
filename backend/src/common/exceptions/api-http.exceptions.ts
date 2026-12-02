import { HttpException, HttpStatus } from '@nestjs/common';

/** Domain exceptions whose HTTP status is normalized by ApiExceptionFilter. */
export class ApiNotFoundException extends HttpException {
  constructor() {
    super('Resource not found', HttpStatus.NOT_FOUND);
  }
}

export class ApiConflictException extends HttpException {
  constructor() {
    super('Resource conflict', HttpStatus.CONFLICT);
  }
}

export class ApiAuthenticationException extends HttpException {
  constructor() {
    super('Authentication required', HttpStatus.UNAUTHORIZED);
  }
}
