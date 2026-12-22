import { ValidateError } from '@tsoa/runtime';
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '../generated/prisma/client';
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnprocessableError,
  type HandlerErrorCode,
} from '../errors';
import type { ErrorResponse } from '../dtos/error.dto';

/**
 * Client-safe responses for Prisma errors caused by the request's data.
 * Prisma's own messages name tables, columns and constraints, so they are
 * logged on the server and never sent to the client.
 */
const prismaErrorResponses: Record<
  string,
  { status: number; code: HandlerErrorCode; message: string }
> = {
  P2000: { status: 400, code: 'VALUE_TOO_LONG', message: 'A provided value is too long' },
  P2002: {
    status: 409,
    code: 'DUPLICATE_VALUE',
    message: 'A resource with the same unique value already exists',
  },
  P2003: {
    status: 400,
    code: 'REFERENCE_MISSING',
    message: 'A referenced resource does not exist',
  },
  P2025: { status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Resource not found' },
};

/** Errors from http-errors (e.g. express.json body parsing) that are safe to expose. */
const isExposableHttpError = (err: unknown): err is { status: number; message: string } =>
  typeof err === 'object' &&
  err !== null &&
  (err as { expose?: unknown }).expose === true &&
  typeof (err as { status?: unknown }).status === 'number' &&
  typeof (err as { message?: unknown }).message === 'string';

/** Sends an error response; typed, so every body has a known code. */
const send = (res: Response, status: number, body: ErrorResponse): Response =>
  res.status(status).json(body);

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
): Response | void {
  if (err instanceof ValidateError) {
    return send(res, 422, {
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: err.fields,
    });
  }

  if (err instanceof ForbiddenError) {
    return send(res, 403, { code: err.code, message: err.message });
  }

  if (err instanceof NotFoundError) {
    return send(res, 404, { code: err.code, message: err.message });
  }

  if (err instanceof ConflictError) {
    return send(res, 409, { code: err.code, message: err.message });
  }

  if (err instanceof AuthError) {
    return send(res, 401, { code: err.code, message: err.message });
  }

  if (err instanceof UnprocessableError) {
    return send(res, 422, { code: err.code, message: err.message });
  }

  if (err instanceof ServiceUnavailableError) {
    return send(res, 503, { code: err.code, message: err.message });
  }

  // Database errors caused by the request's data, with a generic message
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const known = prismaErrorResponses[err.code];
    if (known) {
      console.warn(`Prisma ${err.code}: ${err.message}`);
      return send(res, known.status, { code: known.code, message: known.message });
    }
  }

  // Client errors raised by Express middleware, e.g. malformed JSON bodies
  if (isExposableHttpError(err)) {
    return send(res, err.status, { code: 'BAD_REQUEST', message: err.message });
  }

  // Anything else is unexpected: log it, but never leak its details
  console.error(err);
  return send(res, 500, { code: 'INTERNAL_ERROR', message: 'Internal server error' });
}
