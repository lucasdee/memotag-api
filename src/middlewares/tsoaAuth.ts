import { env } from '../config/env';
import { verifiedUserId } from '../config/jwt';
import type { Request } from 'express';
import { AuthError } from '../errors';

/** The authenticated caller. tsoa puts it on `req.user`. */
export interface AuthUser {
  userId: number;
}

export const expressAuthentication = async (
  req: Request,
  securityName: string,
): Promise<AuthUser> => {
  if (securityName !== 'jwt') {
    throw new AuthError('TOKEN_INVALID', 'Unsupported security type');
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('TOKEN_MISSING', 'No token provided');
  }

  const userId = verifiedUserId(authHeader.substring(7), env.jwt.secret);
  if (userId === null) throw new AuthError('TOKEN_INVALID', 'Invalid token');

  return { userId };
};
