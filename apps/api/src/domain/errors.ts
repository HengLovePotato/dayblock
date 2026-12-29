/** Machine-readable codes for business-rule violations; the HTTP layer maps them to 409/422. */
export type DomainErrorCode =
  // 409: conflicts with the current state
  | 'OVERLAP'
  | 'INVALID_TRANSITION'
  | 'ALREADY_ACTIVE'
  | 'NOT_TODAY'
  | 'TASK_CLOSED'
  | 'TASK_HAS_HISTORY'
  | 'TASK_HAS_ACTIVE_BLOCK'
  | 'AREA_ARCHIVED'
  // 422: the request itself does not make sense
  | 'INVALID_TIME'
  | 'INVALID_TIME_RANGE'
  | 'INVALID_DATE'
  | 'DAY_IN_PAST'
  | 'FROM_REQUIRED'
  | 'INVALID_SETTINGS';

export const UNPROCESSABLE_CODES: ReadonlySet<DomainErrorCode> = new Set([
  'INVALID_TIME',
  'INVALID_TIME_RANGE',
  'INVALID_DATE',
  'DAY_IN_PAST',
  'FROM_REQUIRED',
  'INVALID_SETTINGS',
]);

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
