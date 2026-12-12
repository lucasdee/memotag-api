import { env } from '../config/env';
import { verifiedUserId } from '../config/jwt';
import type { Request } from 'express';
import { AuthError } from '../errors';

/** The authenticated caller. tsoa puts it on `req.user`. */
export interface AuthUser {
  userId: number;
}

// Async with nothing to await: tsoa expects a promise, with the errors thrown here as rejections.
// eslint-disable-next-line @typescript-eslint/require-await
export async function expressAuthentication(req: Request, securityName: string): Promise<AuthUser> {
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
}
