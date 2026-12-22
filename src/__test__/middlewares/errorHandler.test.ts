import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidateError } from '@tsoa/runtime';
import type { NextFunction, Request, Response } from 'express';
import { errorHandler } from '../../middlewares/errorHandler';
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} from '../../errors';
import { Prisma } from '../../generated/prisma/client';
import { prismaError } from '../helpers/errors';

const run = (err: unknown) => {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  errorHandler(err, {} as Request, res as unknown as Response, vi.fn() as NextFunction);
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

/** A Prisma error whose message contains internals that must never reach clients. */
const revealingError = (code: string) =>
  prismaError(
    code,
    `Invalid prisma.user.create() invocation: constraint \`users_email_key\` failed (${code})`,
  );

const INTERNAL = {
  status: 500,
  body: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('errorHandler', () => {
  it('maps ValidateError to 422 with field details', () => {
    const fields = { 'body.title': { message: 'too short' } };
    expect(run(new ValidateError(fields, 'invalid'))).toEqual({
      status: 422,
      body: { code: 'VALIDATION_FAILED', message: 'Validation failed', details: fields },
    });
  });

  it('maps ForbiddenError to 403 with its code', () => {
    expect(run(new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password'))).toEqual({
      status: 403,
      body: { code: 'INCORRECT_PASSWORD', message: 'Incorrect password' },
    });
  });

  it('maps NotFoundError to 404 with its code', () => {
    expect(run(new NotFoundError('USER_NOT_FOUND', 'User not found'))).toEqual({
      status: 404,
      body: { code: 'USER_NOT_FOUND', message: 'User not found' },
    });
  });

  it('maps ConflictError to 409 with its code', () => {
    expect(run(new ConflictError('USERNAME_TAKEN', 'Username is already taken'))).toEqual({
      status: 409,
      body: { code: 'USERNAME_TAKEN', message: 'Username is already taken' },
    });
  });

  it('maps UnprocessableError to 422 with its code and no details', () => {
    const err = new UnprocessableError('PASSWORD_TOO_COMMON', 'This password is too common');
    expect(run(err)).toEqual({
      status: 422,
      body: { code: 'PASSWORD_TOO_COMMON', message: 'This password is too common' },
    });
  });

  it('maps AuthError to 401 with its code', () => {
    expect(run(new AuthError('TOKEN_INVALID', 'Invalid token'))).toEqual({
      status: 401,
      body: { code: 'TOKEN_INVALID', message: 'Invalid token' },
    });
  });

  describe('Prisma errors', () => {
    it.each([
      ['P2000', 400, 'VALUE_TOO_LONG', 'A provided value is too long'],
      ['P2002', 409, 'DUPLICATE_VALUE', 'A resource with the same unique value already exists'],
      ['P2003', 400, 'REFERENCE_MISSING', 'A referenced resource does not exist'],
      ['P2025', 404, 'RESOURCE_NOT_FOUND', 'Resource not found'],
    ])('maps %s to %i %s with a generic message', (prismaCode, status, code, message) => {
      expect(run(revealingError(prismaCode))).toEqual({ status, body: { code, message } });
    });

    it('maps unknown Prisma codes to 500 without leaking the message', () => {
      expect(run(revealingError('P2034'))).toEqual(INTERNAL);
      expect(console.error).toHaveBeenCalled();
    });

    it('maps other Prisma errors to 500 without leaking the message', () => {
      const err = new Prisma.PrismaClientValidationError('Argument `email` is missing.', {
        clientVersion: '7.4.2',
      });
      expect(run(err)).toEqual(INTERNAL);
    });
  });

  it('passes through exposable client errors from Express middleware', () => {
    const err = Object.assign(new SyntaxError('Unexpected token } in JSON'), {
      status: 400,
      expose: true,
    });
    expect(run(err)).toEqual({
      status: 400,
      body: { code: 'BAD_REQUEST', message: 'Unexpected token } in JSON' },
    });
  });

  it('does not expose http errors marked as not exposable', () => {
    const err = Object.assign(new Error('socket hang up'), { status: 500, expose: false });
    expect(run(err)).toEqual(INTERNAL);
  });

  it('maps unexpected Errors to 500 without leaking the message', () => {
    expect(run(new TypeError("Cannot read properties of undefined (reading 'id')"))).toEqual(
      INTERNAL,
    );
    expect(console.error).toHaveBeenCalled();
  });

  it('maps non-Error values to 500 without leaking them', () => {
    expect(run('secret detail')).toEqual(INTERNAL);
  });
});
