import { env } from '../config/env';
import { signToken, verifiedUserId } from '../config/jwt';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { userRepository } from '../repositories/user.repository';
import { tokenRepository } from '../repositories/token.repository';
import { settingsRepository } from '../repositories/settings.repository';
import { LoginRequest, RegisterRequest } from '../dtos/auth.dto';
import { AuthError, ConflictError, ForbiddenError, NotFoundError } from '../errors';
import { AuthTokens } from './types';
import { User, UserSummary, UserUpdateRequest, UserWithRole } from '../dtos/user.dto';
import { Role } from '../generated/prisma/enums';
import { bodyValidationError } from '../utils/bodyValidationError';
import { requireKnownCurrency } from '../utils/currency';
import { assertPasswordFitsBcrypt } from '../utils/password';
import { normalizeNewEmail } from '../utils/email';
import { normalizeNewUsername, normalizeUsername } from '../utils/username';
import { requireGlobalAdmin } from './globalAdmin';

const {
  secret,
  refreshSecret,
  refreshHashSecret,
  accessTokenExpiresInMinutes,
  refreshTokenExpiresInDays,
} = env.jwt;

/** The same limit as the DTOs' `displayName`; the column is VARCHAR(64). */
const MAX_DISPLAY_NAME_LENGTH = 64;

/** How many users a search returns when the caller doesn't say. */
export const USER_SEARCH_DEFAULT_LIMIT = 20;

type UserSearchParams = { search?: string; limit?: number; offset?: number };

const ROLES_ADMIN_ONLY = 'Only admins can manage global roles';

/** bcrypt cost for stored passwords (`BCRYPT_COST`, 12 unless set). */
export const BCRYPT_COST = env.bcryptCost;

/** The dummy hash for the default cost, so that starting at that cost costs no hash. */
const FIXED_DUMMY_HASH = '$2b$12$iyEVqvY7RZ7iz/x65Ek6..nnmrbCXoGyfwMi//.54YBx0XGSyhDku';

/**
 * A bcrypt hash of a random value nobody knows, at the same cost as real password
 * hashes. Login compares against it when the username doesn't exist, so that an
 * unknown username takes as long to reject as a wrong password and response times
 * don't reveal which usernames are registered. Fixed for the default cost rather than
 * generated at startup, which would add a cost-12 hash to every start; any other cost
 * hashes one at startup, as a fixed hash would no longer cost the same.
 */
export const DUMMY_PASSWORD_HASH =
  bcrypt.getRounds(FIXED_DUMMY_HASH) === BCRYPT_COST
    ? FIXED_DUMMY_HASH
    : bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), BCRYPT_COST);

const createRefreshTokenHash = (refreshToken: string): string => {
  return crypto.createHmac('sha512', refreshHashSecret).update(refreshToken).digest('hex');
};

/**
 * Verifies a refresh token's signature and expiry and returns the user id in it.
 * Any failure is reported as an AuthError (401), never as a raw jsonwebtoken error.
 */
const verifyRefreshToken = (refreshToken: string): number => {
  const userId = verifiedUserId(refreshToken, refreshSecret);
  if (userId === null)
    throw new AuthError('REFRESH_TOKEN_INVALID', 'Invalid or expired refresh token');
  return userId;
};

/**
 * Issues an access token and a refresh token. `familyId` ties the refresh token to
 * the login it was rotated from, so that its whole chain can be revoked on reuse.
 */
const createTokens = async (userId: number, familyId: string): Promise<AuthTokens> => {
  const accessToken = signToken(userId, secret, `${accessTokenExpiresInMinutes}m`);
  const accessTokenExpiresOn = new Date(Date.now() + accessTokenExpiresInMinutes * 60 * 1000);
  const refreshToken = signToken(userId, refreshSecret, `${refreshTokenExpiresInDays}d`);
  const refreshTokenExpiresOn = new Date(
    Date.now() + refreshTokenExpiresInDays * 24 * 60 * 60 * 1000,
  );
  const refreshTokenHash = createRefreshTokenHash(refreshToken);

  await tokenRepository.saveRefreshToken(userId, refreshTokenHash, refreshTokenExpiresOn, familyId);

  return {
    accessToken,
    accessTokenExpiresOn: accessTokenExpiresOn.getTime(),
    refreshToken,
    refreshTokenExpiresOn: refreshTokenExpiresOn.getTime(),
  };
};

class UserService {
  /**
   * Creates an account, unless an admin has turned registration off (ForbiddenError, 403).
   * Invalid input is still reported as such, but a closed registration costs no password hash.
   */
  async register(request: RegisterRequest): Promise<User> {
    const { password, displayName } = request;
    const username = normalizeNewUsername(request.username);
    const email = normalizeNewEmail(request.email);
    assertPasswordFitsBcrypt(password);

    const { registrationEnabled } = await settingsRepository.getSettings();
    if (!registrationEnabled)
      throw new ForbiddenError('REGISTRATION_CLOSED', 'Registration is turned off');

    if (await userRepository.existsByUsername(username)) {
      throw new ConflictError('USERNAME_TAKEN', 'Username is already taken');
    }

    const hashed = await bcrypt.hash(password, BCRYPT_COST);
    return userRepository.createUser({ username, password: hashed, email, displayName });
  }

  async login({ username, password }: LoginRequest): Promise<AuthTokens> {
    assertPasswordFitsBcrypt(password);

    const user = await userRepository.findCredentialsByUsername(normalizeUsername(username));

    // Run bcrypt even for an unknown username (see DUMMY_PASSWORD_HASH).
    const match = await bcrypt.compare(password, user?.password ?? DUMMY_PASSWORD_HASH);
    if (!user || !match) throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials');

    // Every login starts a new family: one per device or session.
    return createTokens(user.id, crypto.randomUUID());
  }

  async refreshAccessToken(currentRefreshToken: string): Promise<AuthTokens> {
    const userId = verifyRefreshToken(currentRefreshToken);

    const currentRefreshTokenHash = createRefreshTokenHash(currentRefreshToken);

    const storedToken = await tokenRepository.findRefreshToken(currentRefreshTokenHash);
    if (!storedToken)
      throw new AuthError(
        'REFRESH_TOKEN_INVALID',
        'Could not find refresh token in database, it might have been revoked',
      );

    if (storedToken.userId !== userId) {
      await tokenRepository.revokeRefreshToken(currentRefreshTokenHash);
      throw new AuthError('REFRESH_TOKEN_INVALID', 'Refresh token does not belong to the user');
    }

    // A token that was already rotated is being used again. Either the client or an
    // attacker holds a stolen copy, and there is no telling which, so end the whole
    // session: the attacker's tokens are revoked, and the user has to log in again.
    if (storedToken.revoked) {
      const { count } = await tokenRepository.revokeTokenFamily(storedToken.familyId);
      console.warn(
        `Refresh token reuse detected for user ${userId}: revoked ${count} token(s) of its family`,
      );
      throw new AuthError('REFRESH_TOKEN_REUSED', 'Refresh token has already been used');
    }

    if (storedToken.expiresAt < new Date()) {
      await tokenRepository.revokeRefreshToken(currentRefreshTokenHash);
      throw new AuthError('REFRESH_TOKEN_EXPIRED', 'Refresh token expired');
    }

    // Only the request that actually marks the token as rotated may issue new tokens.
    // A request that loses this race is not treated as reuse: it is most likely the
    // same client refreshing twice at once, e.g. from two tabs.
    const rotated = await tokenRepository.markRefreshTokenRotated(currentRefreshTokenHash);
    if (!rotated)
      throw new AuthError('REFRESH_TOKEN_REUSED', 'Refresh token has already been used');

    return createTokens(userId, storedToken.familyId);
  }

  async logout(refreshToken: string): Promise<void> {
    verifyRefreshToken(refreshToken);

    const refreshTokenHash = createRefreshTokenHash(refreshToken);

    // Ends the whole session, including the rows kept for rotated tokens.
    // Idempotent: logging out with a token that is already gone still succeeds.
    const storedToken = await tokenRepository.findRefreshToken(refreshTokenHash);
    if (storedToken) {
      await tokenRepository.revokeTokenFamily(storedToken.familyId);
    }
  }

  async revokeExpiredTokens(userId: number): Promise<void> {
    await requireGlobalAdmin(userId, 'TOKENS_ADMIN_ONLY', 'Only admins can revoke expired tokens');
    await tokenRepository.revokeExpiredTokens();
  }

  /**
   * Deletes the user's account after checking their password, with their memos and
   * every assignment they made or have; see `userRepository.deleteUserWithContent`.
   * A wrong password is a ForbiddenError (403), not an AuthError: the caller is signed
   * in, and a 401 would make clients refresh their token and retry.
   */
  async deleteAccount(userId: number, password: string): Promise<void> {
    assertPasswordFitsBcrypt(password);

    const user = await userRepository.findCredentialsById(userId);
    // Run bcrypt even when the user is gone, like login does (see DUMMY_PASSWORD_HASH).
    const match = await bcrypt.compare(password, user?.password ?? DUMMY_PASSWORD_HASH);
    if (!user) throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    if (!match) throw new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password');

    if (!(await userRepository.deleteUserWithContent(userId))) {
      throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    }
  }

  /** The user's own profile. A deleted account's still valid access token finds none (404). */
  async getProfile(id: number): Promise<User> {
    const user = await userRepository.findById(id);
    if (!user) throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    return user;
  }

  /**
   * Changes the user's own display name or default currency. The display name is stored trimmed
   * and in NFC, its length checked again after (NFC lengthens a few characters); null or only
   * spaces removes it.
   */
  async updateProfile(id: number, { displayName, currency }: UserUpdateRequest): Promise<User> {
    requireKnownCurrency(currency);
    const name = displayName?.normalize('NFC').trim();
    if (name && name.length > MAX_DISPLAY_NAME_LENGTH) {
      throw bodyValidationError(
        'displayName',
        `Please provide a display name that is at most ${MAX_DISPLAY_NAME_LENGTH} characters long`,
      );
    }
    const user = await userRepository.updateUser(id, {
      displayName: displayName === undefined ? undefined : name || null,
      currency,
    });
    if (!user) throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    return user;
  }

  /** Other users, for picking one: `search` matches the username or display name. */
  async searchUsers(
    callerId: number,
    { search, limit = USER_SEARCH_DEFAULT_LIMIT, offset = 0 }: UserSearchParams = {},
  ): Promise<UserSummary[]> {
    return userRepository.searchUsers({ excludeId: callerId, search, limit, offset });
  }

  /**
   * Users with their global roles, for an admin managing them: without `search` the MODs and
   * ADMINs, with it anyone matching. Only global ADMINs may list them.
   */
  async listUserRoles(
    callerId: number,
    { search, limit = USER_SEARCH_DEFAULT_LIMIT, offset = 0 }: UserSearchParams = {},
  ): Promise<UserWithRole[]> {
    await requireGlobalAdmin(callerId, 'ROLES_ADMIN_ONLY', ROLES_ADMIN_ONLY);
    return userRepository.searchUsersWithRoles({ search, limit, offset });
  }

  /**
   * Gives a user another global role. Only global ADMINs may, also to themselves, but the
   * last ADMIN keeps the role, so that someone can always manage the system.
   */
  async setUserRole(callerId: number, userUuid: string, role: Role): Promise<UserWithRole> {
    await requireGlobalAdmin(callerId, 'ROLES_ADMIN_ONLY', ROLES_ADMIN_ONLY);
    const user = await userRepository.setRole(userUuid, role);
    if (user === 'NOT_FOUND') throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    if (user === 'LAST_ADMIN') {
      throw new ConflictError(
        'LAST_ADMIN',
        "The only admin can't be given another role; make someone else an admin first",
      );
    }
    return user;
  }
}

export const userService = new UserService();
