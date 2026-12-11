import { describe, it, expect, vi } from 'vitest';
import { prismaError } from '../helpers/errors';
import {
  isWriteConflict,
  retryOnWriteConflict,
  WRITE_CONFLICT_CODE,
} from '../../utils/retryOnWriteConflict';

describe('isWriteConflict', () => {
  it('is true only for a P2034 error from Prisma', () => {
    expect(isWriteConflict(prismaError(WRITE_CONFLICT_CODE))).toBe(true);
    expect(isWriteConflict(prismaError('P2002'))).toBe(false);
    expect(isWriteConflict(new Error('P2034'))).toBe(false);
    expect(isWriteConflict(undefined)).toBe(false);
  });
});

describe('retryOnWriteConflict', () => {
  it('returns the result of the first attempt that succeeds', async () => {
    const transaction = vi.fn().mockResolvedValue('done');

    await expect(retryOnWriteConflict(transaction)).resolves.toBe('done');
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('runs the transaction again after a write conflict', async () => {
    const transaction = vi
      .fn()
      .mockRejectedValueOnce(prismaError(WRITE_CONFLICT_CODE))
      .mockRejectedValueOnce(prismaError(WRITE_CONFLICT_CODE))
      .mockResolvedValue('done');

    await expect(retryOnWriteConflict(transaction)).resolves.toBe('done');
    expect(transaction).toHaveBeenCalledTimes(3);
  });

  it('gives up after the last attempt and throws its error', async () => {
    const conflict = prismaError(WRITE_CONFLICT_CODE);
    const transaction = vi.fn().mockRejectedValue(conflict);

    await expect(retryOnWriteConflict(transaction, 2)).rejects.toBe(conflict);
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('throws other errors at once', async () => {
    const unique = prismaError('P2002');
    const transaction = vi.fn().mockRejectedValue(unique);

    await expect(retryOnWriteConflict(transaction)).rejects.toBe(unique);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
