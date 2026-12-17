import { userRepository } from '../repositories/user.repository';
import { ForbiddenError, type ForbiddenErrorCode } from '../errors';
import { Role } from '../generated/prisma/enums';

const ROLE_RANK: Role[] = [Role.USER, Role.MOD, Role.ADMIN];

/**
 * Throws a ForbiddenError (403) with the given code and message unless the user's global role
 * is `min` or above (ADMIN is above MOD). The role is read from the database rather than the
 * token, so that a user whose role was lowered loses the right at once, and a deleted user is
 * refused.
 */
export const requireGlobalRole = async (
  userId: number,
  min: Role,
  code: ForbiddenErrorCode,
  message: string,
): Promise<void> => {
  const user = await userRepository.findById(userId);
  if (!user || ROLE_RANK.indexOf(user.role) < ROLE_RANK.indexOf(min)) {
    throw new ForbiddenError(code, message);
  }
};

/** Like `requireGlobalRole`, for rights only global ADMINs have. */
export const requireGlobalAdmin = (userId: number, code: ForbiddenErrorCode, message: string) =>
  requireGlobalRole(userId, Role.ADMIN, code, message);
