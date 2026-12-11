import type { ErrorCode } from '../errors';

// Interfaces, not classes like the other DTOs: nothing builds these at runtime. They only
// describe, for the spec and errorHandler, the bodies errorHandler sends.

/** One invalid field of a 422 response. */
export interface FieldError {
  /** @example "Please provide a title that is at least 3 characters long" */
  message: string;

  /** The value that was sent, if there was one. */
  value?: unknown;
}

/** The body of every error response. */
export interface ErrorResponse {
  /**
   * What went wrong, as a stable name for programs to tell errors apart. Unlike `message`,
   * a code never changes its meaning.
   * @example "MEMO_NO_ACCESS"
   */
  code: ErrorCode;

  /**
   * What went wrong, as an English sentence for people.
   * @example "Memo not found or you do not have access to it"
   */
  message: string;

  /** Only with `VALIDATION_FAILED`: the invalid fields, keyed like `body.title`. */
  details?: Record<string, FieldError>;
}
