// The errors services throw, which errorHandler turns into responses. Each carries a code: a
// stable name for what went wrong, so clients can tell errors apart, and word them in their own
// language, without matching the English message, which may change.

/** 401 codes: the caller isn't, or is no longer, authenticated. */
export type AuthErrorCode =
  | 'TOKEN_MISSING'
  | 'TOKEN_INVALID'
  | 'REFRESH_TOKEN_MISSING'
  | 'REFRESH_TOKEN_INVALID'
  | 'REFRESH_TOKEN_REUSED'
  | 'REFRESH_TOKEN_EXPIRED'
  | 'INVALID_CREDENTIALS';

/** 403 codes: the caller may not do this. */
export type ForbiddenErrorCode =
  | 'REGISTRATION_CLOSED'
  | 'EMAIL_NOT_VERIFIED'
  | 'VERIFICATION_CODE_INVALID'
  | 'VERIFICATION_CODE_EXPIRED'
  | 'INCORRECT_PASSWORD'
  | 'SETTINGS_ADMIN_ONLY'
  | 'TOKENS_ADMIN_ONLY'
  | 'ROLES_ADMIN_ONLY'
  | 'CATALOG_MOD_ONLY'
  | 'MEMO_NO_ACCESS'
  | 'MEMO_EDIT_FORBIDDEN'
  | 'MEMO_DELETE_FORBIDDEN'
  | 'MEMO_ASSIGN_FORBIDDEN'
  | 'ROLE_NOT_ASSIGNABLE'
  | 'AUTHOR_NOT_REMOVABLE'
  | 'ASSIGNMENT_REMOVE_FORBIDDEN'
  | 'SHOPPING_LIST_NO_ACCESS'
  | 'SHOPPING_LIST_EDIT_FORBIDDEN'
  | 'SHOPPING_LIST_DELETE_FORBIDDEN'
  | 'SHOPPING_LIST_ASSIGN_FORBIDDEN'
  | 'SHOPPING_LIST_ROLE_NOT_ASSIGNABLE'
  | 'SHOPPING_LIST_AUTHOR_NOT_REMOVABLE'
  | 'SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN';

/** 404 codes: something the request names doesn't exist. */
export type NotFoundErrorCode =
  | 'ROUTE_NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'NOT_ASSIGNED'
  | 'CATEGORY_NOT_FOUND'
  | 'PRODUCT_NOT_FOUND'
  | 'SHOPPING_LIST_NOT_ASSIGNED'
  | 'SHOPPING_LIST_ITEM_NOT_FOUND';

/** 409 codes: the request clashes with what is already there. */
export type ConflictErrorCode =
  | 'USERNAME_TAKEN'
  | 'MEMO_CHANGED'
  | 'ALREADY_ASSIGNED'
  | 'LAST_ADMIN'
  | 'CATEGORY_NAME_TAKEN'
  | 'PRODUCT_NAME_TAKEN'
  | 'CATEGORY_ORDER_CHANGED'
  | 'SHOPPING_LIST_CHANGED'
  | 'SHOPPING_LIST_ALREADY_ASSIGNED'
  | 'SHOPPING_LIST_FULL'
  | 'SHOPPING_LIST_CURRENCY_LOCKED';

/**
 * 422 codes: the request is valid, but a rule that needs more than the field itself refuses it.
 * They have codes of their own, unlike the field checks' VALIDATION_FAILED, so that clients can
 * word them in their own language.
 */
export type UnprocessableErrorCode = 'PASSWORD_TOO_COMMON' | 'PASSWORD_BREACHED';

/** 503 codes: a service the API depends on, such as the mail server, failed. */
export type ServiceUnavailableErrorCode = 'EMAIL_SEND_FAILED';

/**
 * Codes for errors that aren't thrown as an AuthError, ForbiddenError, NotFoundError,
 * ConflictError, UnprocessableError or ServiceUnavailableError: validation, database errors
 * caused by the request's data, malformed requests, rate limits and unexpected errors.
 */
export type HandlerErrorCode =
  | 'VALIDATION_FAILED'
  | 'VALUE_TOO_LONG'
  | 'DUPLICATE_VALUE'
  | 'REFERENCE_MISSING'
  | 'RESOURCE_NOT_FOUND'
  | 'BAD_REQUEST'
  | 'TOO_MANY_REQUESTS'
  | 'INTERNAL_ERROR';

/** Every code an error response can carry. */
export type ErrorCode =
  | AuthErrorCode
  | ForbiddenErrorCode
  | NotFoundErrorCode
  | ConflictErrorCode
  | UnprocessableErrorCode
  | ServiceUnavailableErrorCode
  | HandlerErrorCode;

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export class ForbiddenError extends Error {
  readonly code: ForbiddenErrorCode;

  constructor(code: ForbiddenErrorCode, message: string) {
    super(message);
    this.name = 'ForbiddenError';
    this.code = code;
  }
}

export class NotFoundError extends Error {
  readonly code: NotFoundErrorCode;

  constructor(code: NotFoundErrorCode, message: string) {
    super(message);
    this.name = 'NotFoundError';
    this.code = code;
  }
}

export class ConflictError extends Error {
  readonly code: ConflictErrorCode;

  constructor(code: ConflictErrorCode, message: string) {
    super(message);
    this.name = 'ConflictError';
    this.code = code;
  }
}

export class UnprocessableError extends Error {
  readonly code: UnprocessableErrorCode;

  constructor(code: UnprocessableErrorCode, message: string) {
    super(message);
    this.name = 'UnprocessableError';
    this.code = code;
  }
}

export class ServiceUnavailableError extends Error {
  readonly code: ServiceUnavailableErrorCode;

  constructor(code: ServiceUnavailableErrorCode, message: string) {
    super(message);
    this.name = 'ServiceUnavailableError';
    this.code = code;
  }
}
