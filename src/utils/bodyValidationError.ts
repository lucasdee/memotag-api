import { ValidateError } from '@tsoa/runtime';

/**
 * The 422 ValidateError that tsoa raises for an invalid request body, for checks that run after
 * tsoa's own: the response has the same shape, so clients can't tell the two apart.
 */
export const bodyValidationError = (field: string, message: string): ValidateError =>
  new ValidateError({ [`body.${field}`]: { message } }, 'Validation failed');
