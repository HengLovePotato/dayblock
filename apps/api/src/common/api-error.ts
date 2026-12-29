import { HttpException, HttpStatus } from '@nestjs/common';

/** Body of every error response: `{ "error": { "code", "message", "details"? } }`. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    const body: ApiErrorBody = { error: { code, message, ...(details ? { details } : {}) } };
    super(body, status);
  }
}

export const notFound = (what: string) =>
  new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found.`);

/** A 422 for one field, in the same shape as DTO validation failures. */
export const fieldError = (field: string, message: string) =>
  new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', message, {
    fields: [{ field, messages: [message] }],
  });
