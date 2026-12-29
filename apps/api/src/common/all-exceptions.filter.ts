import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { DomainError, UNPROCESSABLE_CODES } from '../domain/errors.js';
import type { ApiErrorBody } from './api-error.js';

const STATUS_CODES: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/** Serialises an error with its non-enumerable fields (message, cause) at every depth. */
function errorText(value: unknown): string {
  const seen = new WeakSet<object>();
  try {
    return (
      JSON.stringify(value, (_key, v: unknown) => {
        if (typeof v !== 'object' || v === null) return v;
        if (seen.has(v)) return undefined;
        seen.add(v);
        if (v instanceof Error) {
          return Object.fromEntries(
            Object.getOwnPropertyNames(v).map((name) => [
              name,
              (v as unknown as Record<string, unknown>)[name],
            ]),
          );
        }
        return v;
      }) ?? ''
    );
  } catch {
    return String(value);
  }
}

/**
 * True when PostgreSQL rejected a write with the `blocks_no_overlap` exclusion constraint
 * (SQLSTATE 23P01). Prisma wraps driver-adapter errors differently by version, so look through the
 * whole error, including its cause chain and metadata, for the code or the constraint name.
 */
export function isOverlapViolation(error: unknown): boolean {
  if (error === null || error === undefined) return false;
  const text = errorText(error);
  return text.includes('23P01') || text.includes('blocks_no_overlap');
}

/** Turns every error into the `{ error: { code, message, details } }` shape. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.toResponse(exception);
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : exception);
    res.status(status).json(body);
  }

  private toResponse(exception: unknown): [number, ApiErrorBody] {
    if (exception instanceof DomainError) {
      const status = UNPROCESSABLE_CODES.has(exception.code)
        ? HttpStatus.UNPROCESSABLE_ENTITY
        : HttpStatus.CONFLICT;
      return [
        status,
        {
          error: {
            code: exception.code,
            message: exception.message,
            ...(exception.details ? { details: exception.details } : {}),
          },
        },
      ];
    }
    if (isOverlapViolation(exception)) {
      return [
        HttpStatus.CONFLICT,
        {
          error: {
            code: 'OVERLAP',
            message: 'Another block was just put in that time. Reload the day and try again.',
          },
        },
      ];
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return [
          HttpStatus.CONFLICT,
          { error: { code: 'DUPLICATE', message: 'That already exists.' } },
        ];
      }
      if (exception.code === 'P2025') {
        return [HttpStatus.NOT_FOUND, { error: { code: 'NOT_FOUND', message: 'Not found.' } }];
      }
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'object' && response !== null && 'error' in response) {
        const error = (response as { error: unknown }).error;
        if (typeof error === 'object' && error !== null && 'code' in error) {
          return [status, response as ApiErrorBody];
        }
      }
      const message =
        status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : typeof response === 'string'
            ? response
            : ((response as { message?: string }).message ?? exception.message);
      return [
        status,
        { error: { code: STATUS_CODES[status] ?? 'ERROR', message: String(message) } },
      ];
    }
    return [
      HttpStatus.INTERNAL_SERVER_ERROR,
      { error: { code: 'INTERNAL', message: 'Something went wrong.' } },
    ];
  }
}
