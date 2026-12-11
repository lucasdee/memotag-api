import { expect } from 'vitest';
import { ValidateError, type FieldErrors } from '@tsoa/runtime';
import { Prisma } from '../../generated/prisma/client';

/** The error Prisma throws with this code, such as P2002 for a unique constraint. */
export const prismaError = (code: string, message = `Prisma error ${code}`) =>
  new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: 'test' });

/** The fields of the ValidateError that `fn` throws. Fails the test if it throws anything else. */
export const validationFieldsOf = (fn: () => unknown): FieldErrors => {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(ValidateError);
    return (err as ValidateError).fields;
  }
  throw new Error('Expected a ValidateError, but nothing was thrown');
};
