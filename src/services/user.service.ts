import { env } from '../config/env';
import { signToken, verifiedUserId } from '../config/jwt';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { userRepository } from '../repositories/user.repository';
import { tokenRepository } from '../repositories/token.repository';
import { settingsRepository } from '../repositories/settings.repository';
import {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResendVerificationRequest,
  VerifyEmailRequest,
} from '../dtos/auth.dto';
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../errors';
import { sendMail } from '../config/mailer';
import { AuthTokens } from './types';
import { User, UserSummary, UserUpdateRequest, UserWithRole } from '../dtos/user.dto';
import { Role } from '../generated/prisma/enums';
import type { UserCreateInput } from '../generated/prisma/models';
import { bodyValidationError } from '../utils/bodyValidationError';
import { requireKnownCurrency } from '../utils/currency';
import { assertPasswordFitsBcrypt, assertPasswordPolicy } from '../utils/password';
import { assertNotBreached } from '../utils/pwnedPasswords';
import { normalizeNewEmail } from '../utils/email';
import { normalizeNewUsername, normalizeUsername } from '../utils/username';
import { passwordChangedEmail } from '../utils/passwordChangedEmail';
import {
  EMAIL_CODE_TTL_MINUTES,
  verificationEmail,
  type EmailLanguage,
} from '../utils/verificationEmail';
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

/** Wrong tries a code that confirms an email address allows before a new one is needed. */
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

/** How long after a code is sent before another can be: each one is an email. */
const EMAIL_CODE_RESEND_SECONDS = 60;

/** How long an unconfirmed account holds its username and email before a registration takes them. */
const UNVERIFIED_ACCOUNT_HOURS = 24;

/** A new 8-digit code, every one of the 10^8 equally likely. */
const newEmailCode = (): string => crypto.randomInt(100_000_000).toString().padStart(8, '0');

/**
 * Codes are stored as an HMAC keyed like refresh tokens: all 10^8 codes are hashed in moments, so
 * a plain hash would give the codes of a leaked database away. The prefix keeps them apart from
 * refresh tokens.
 */
const hashEmailCode = (code: string): string => createRefreshTokenHash(`email-code:${code}`);

const emailCodeExpiry = (): Date => new Date(Date.now() + EMAIL_CODE_TTL_MINUTES * 60 * 1000);

/** Emails the code, or throws a ServiceUnavailableError (503) if the mail server refuses it. */
const sendEmailCode = async (to: string, code: string, language?: EmailLanguage) => {
  try {
    await sendMail({ to, ...verificationEmail(code, language) });
  } catch (err) {
    console.error('Could not send a verification email:', err);
    throw new ServiceUnavailableError(
      'EMAIL_SEND_FAILED',
      'The email with the code could not be sent, please try again later',
    );
  }
};

/**
 * Emails the unconfirmed user a new code, which replaces the one they had, unless that one was
 * sent less than a minute ago: its email is still on its way, and a double click, or anyone with
 * the password, can't flood the mailbox.
 */
const renewEmailCode = async (user: { id: number; email: string }, language?: EmailLanguage) => {
  const code = newEmailCode();
  const expiresAt = emailCodeExpiry();
  // A code that expires after this one minus the pause was sent within the pause.
  const sentTooRecently = new Date(expiresAt.getTime() - EMAIL_CODE_RESEND_SECONDS * 1000);
  if (
    await userRepository.replaceEmailCode(user.id, hashEmailCode(code), expiresAt, sentTooRecently)
  ) {
    await sendEmailCode(user.email, code, language);
  }
};

/**
 * Waits for a registration's email, and removes the unconfirmed account if it can't be sent, so
 * that registering again works at once.
 */
const removeUnlessSent = async (uuid: string, sending: Promise<void>) => {
  try {
    await sending;
  } catch (err) {
    await userRepository.deleteUnverified(uuid);
    throw err;
  }
};

/**
 * The account the username and password belong to, or an AuthError (401). bcrypt runs even for
 * an unknown username (see DUMMY_PASSWORD_HASH).
 */
const checkCredentials = async ({ username, password }: LoginRequest) => {
  assertPasswordFitsBcrypt(password);
  const user = await userRepository.findCredentialsByUsername(normalizeUsername(username));
  const match = await bcrypt.compare(password, user?.password ?? DUMMY_PASSWORD_HASH);
  if (!user || !match) throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials');
  return user;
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

/**
 * The login (token family) of a refresh token, if it is one of the user's stored tokens; null
 * otherwise. A rotated token still names its login: another tab may have refreshed after the
 * request left with the cookie it had.
 */
const familyOf = async (userId: number, refreshToken?: string): Promise<string | null> => {
  if (!refreshToken) return null;
  const stored = await tokenRepository.findRefreshToken(createRefreshTokenHash(refreshToken));
  return stored?.userId === userId ? stored.familyId : null;
};

class UserService {
  /**
   * Creates an account, unless an admin has turned registration off (ForbiddenError, 403).
   * Invalid input is still reported as such, but a closed registration costs no password hash.
   * The password must meet `assertPasswordPolicy` and not appear in a known breach.
   *
   * While an admin requires email addresses to be confirmed, the account starts unconfirmed and
   * the code is emailed to it. If the email can't be sent, the account is removed again and a
   * ServiceUnavailableError (503) thrown: nobody could confirm it, and it would hold its username
   * and email for a day.
   *
   * An unconfirmed account with the same username and password is the caller's own, say with a
   * mistyped email address, so the new account replaces it at once. If the email address is the
   * same too, the account stays, and gets a new code only as often as `resendVerificationCode`
   * sends one: repeating a registration must not be a way around that pause.
   */
  async register(request: RegisterRequest): Promise<User> {
    const { password, displayName, language } = request;
    const username = normalizeNewUsername(request.username);
    const email = normalizeNewEmail(request.email);
    assertPasswordFitsBcrypt(password);
    assertPasswordPolicy(password, { username, email });

    const { registrationEnabled, emailVerificationRequired } =
      await settingsRepository.getSettings();
    if (!registrationEnabled)
      throw new ForbiddenError('REGISTRATION_CLOSED', 'Registration is turned off');

    // An account nobody confirmed for a day gives its username and email up, so a mistyped
    // address, or someone else's, doesn't hold them for good. While confirmation isn't required
    // there are none: turning it off confirms them all.
    if (emailVerificationRequired) {
      const cutoff = new Date(Date.now() - UNVERIFIED_ACCOUNT_HOURS * 60 * 60 * 1000);
      await userRepository.deleteStaleUnverified(username, email, cutoff);
    }

    const existing = await userRepository.findCredentialsByUsername(username);
    if (existing) {
      // bcrypt runs for a confirmed account too, against a hash nothing matches, so that the time
      // a 409 takes doesn't tell which accounts are unconfirmed.
      const hash = existing.emailVerifiedAt ? DUMMY_PASSWORD_HASH : existing.password;
      if (!(await bcrypt.compare(password, hash))) {
        throw new ConflictError('USERNAME_TAKEN', 'Username is already taken');
      }
      if (emailVerificationRequired && existing.email === email) {
        const user = await userRepository.updateUser(existing.id, {
          displayName: displayName ?? null,
        });
        // Null if the account was deleted meanwhile; it is then created like any other.
        if (user) {
          await removeUnlessSent(user.uuid, renewEmailCode(existing, language));
          return user;
        }
      }
    }
    const createUser = (data: UserCreateInput) =>
      existing
        ? userRepository.replaceUnverified(existing.uuid, data)
        : userRepository.createUser(data);

    // Only now, when an account will be created, so that a closed registration or a taken
    // username costs no request to Have I Been Pwned.
    await assertNotBreached(password);
    const hashed = await bcrypt.hash(password, BCRYPT_COST);
    if (!emailVerificationRequired) {
      return createUser({ username, password: hashed, email, displayName });
    }

    const code = newEmailCode();
    const user = await createUser({
      username,
      password: hashed,
      email,
      displayName,
      emailVerifiedAt: null,
      emailCodeHash: hashEmailCode(code),
      emailCodeExpiresAt: emailCodeExpiry(),
    });
    await removeUnlessSent(user.uuid, sendEmailCode(email, code, language));
    return user;
  }

  async login(credentials: LoginRequest): Promise<AuthTokens> {
    const user = await checkCredentials(credentials);

    // Only after the password is right: whether an account still waits for its code is nobody
    // else's business.
    if (!user.emailVerifiedAt) {
      throw new ForbiddenError(
        'EMAIL_NOT_VERIFIED',
        'Please confirm your email address with the code sent to it',
      );
    }

    // Every login starts a new family: one per device or session.
    return createTokens(user.id, crypto.randomUUID());
  }

  /**
   * Confirms the user's email address with the code emailed to it, and logs them in. The password
   * is checked first, so only the account's owner can spend its tries at the code. An account
   * already confirmed, say from another tab, is just logged in.
   */
  async verifyEmail({ code, ...credentials }: VerifyEmailRequest): Promise<AuthTokens> {
    const user = await checkCredentials(credentials);

    if (!user.emailVerifiedAt) {
      const result = await userRepository.useEmailCode(
        user.id,
        hashEmailCode(code),
        EMAIL_CODE_MAX_ATTEMPTS,
      );
      if (result === 'INVALID') {
        throw new ForbiddenError('VERIFICATION_CODE_INVALID', 'The code is incorrect');
      }
      if (result === 'EXPIRED') {
        throw new ForbiddenError(
          'VERIFICATION_CODE_EXPIRED',
          'The code is no longer valid, please request a new one',
        );
      }
    }

    return createTokens(user.id, crypto.randomUUID());
  }

  /**
   * Emails a new code to the user, whose email address isn't confirmed yet. Nothing happens if it
   * is confirmed, or if a code was sent less than a minute ago (see `renewEmailCode`).
   */
  async resendVerificationCode({
    language,
    ...credentials
  }: ResendVerificationRequest): Promise<void> {
    const user = await checkCredentials(credentials);
    if (!user.emailVerifiedAt) await renewEmailCode(user, language);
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

  /**
   * Changes the user's password, after checking the current one: a wrong one is a ForbiddenError
   * (403), not an AuthError, as for `deleteAccount`. The new one is checked as at registration
   * first, as invalid input is reported as such.
   *
   * Unless `signOutOtherDevices` is false, every other login of the user ends, in the same
   * transaction: a password that leaked mustn't leave a session behind. `refreshToken` is the
   * caller's refresh cookie, which reaches this endpoint as it is under /auth; its login, the
   * caller's own device, stays signed in. Without one, or with one that isn't the user's, every
   * login ends. Access tokens already issued stay valid until they expire.
   *
   * Then it emails the account about the change, in `language`, so that the owner of an account
   * someone else took over hears of it. Only confirmed accounts can log in, so the address is one.
   */
  async changePassword(
    userId: number,
    { currentPassword, newPassword, signOutOtherDevices = true, language }: ChangePasswordRequest,
    refreshToken?: string,
  ): Promise<void> {
    assertPasswordFitsBcrypt(currentPassword, 'currentPassword');
    assertPasswordFitsBcrypt(newPassword, 'newPassword');

    const user = await userRepository.findCredentialsById(userId);
    // Run bcrypt even when the user is gone, like login does (see DUMMY_PASSWORD_HASH).
    const match = await bcrypt.compare(currentPassword, user?.password ?? DUMMY_PASSWORD_HASH);
    if (!user) throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    assertPasswordPolicy(newPassword, user, 'newPassword');
    if (!match) throw new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password');
    await assertNotBreached(newPassword);

    const hashed = await bcrypt.hash(newPassword, BCRYPT_COST);
    const signOut = signOutOtherDevices
      ? { keepFamilyId: await familyOf(userId, refreshToken) }
      : undefined;
    if (!(await userRepository.updatePassword(userId, hashed, signOut))) {
      throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    }

    const change = {
      username: user.username,
      at: new Date(),
      signedOutOthers: signOutOtherDevices,
    };
    try {
      await sendMail({ to: user.email, ...passwordChangedEmail(change, language) });
    } catch (err) {
      // The password has changed by now, so a mail server that refuses the email mustn't turn
      // the change into an error, unlike the codes' 503: the client would think it failed.
      console.error('Could not send a password change email:', err);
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
