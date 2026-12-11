import crypto from 'crypto';
import jwt, { type Algorithm, type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { subjectFor, userIdFromSubject } from '../utils/jwtSubject';

/**
 * The only algorithm tokens are signed with and the only one accepted when verifying
 * them. Pinning it means a token can't choose how it is checked (e.g. `alg: none`), and
 * a change in jsonwebtoken's defaults can't widen what is accepted.
 */
export const JWT_ALGORITHM: Algorithm = 'HS256';

/**
 * A token for the user, signed with `secret`. A random `jti` makes every token unique: without
 * it, tokens issued for the same user within the same second are identical, and the refresh
 * token's hash collides with the unique constraint on refresh_tokens.tokenHash.
 */
export const signToken = (
  userId: number,
  secret: string,
  expiresIn: NonNullable<SignOptions['expiresIn']>,
): string =>
  jwt.sign({ sub: subjectFor(userId) }, secret, {
    algorithm: JWT_ALGORITHM,
    expiresIn,
    jwtid: crypto.randomUUID(),
  });

/**
 * The user id in a token signed with `secret` that hasn't expired, or null for any other
 * token: a bad signature, another algorithm, an expired token or a malformed `sub`.
 */
export const verifiedUserId = (token: string, secret: string): number | null => {
  let payload: string | JwtPayload;
  try {
    payload = jwt.verify(token, secret, { algorithms: [JWT_ALGORITHM] });
  } catch {
    return null;
  }
  return typeof payload === 'string' ? null : userIdFromSubject(payload.sub);
};
