import { userRepository } from '../repositories/user.repository';
import { ForbiddenError, type ForbiddenErrorCode } from '../errors';
import { Role } from '../generated/prisma/enums';

/**
 * Throws a ForbiddenError (403) with the given code and message unless the user's global role
 * is ADMIN. The role is read from the database rather than the token, so that a user whose role
 * was lowered loses the right at once, and a deleted user is refused.
 */
export const requireGlobalAdmin = async (
  userId: number,
  code: ForbiddenErrorCode,
  message: string,
): Promise<void> => {
  const user = await userRepository.findById(userId);
  if (user?.role !== Role.ADMIN) throw new ForbiddenError(code, message);
};
