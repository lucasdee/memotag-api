import { Prisma } from '../generated/prisma/client';

/** Whether `err` is Prisma's error with this code, such as P2002 for a unique constraint. */
export const isPrismaError = (
  err: unknown,
  code: string,
): err is Prisma.PrismaClientKnownRequestError =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
