import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { ValidateError } from '@tsoa/runtime';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import {
  BCRYPT_COST,
  DUMMY_PASSWORD_HASH,
  EMAIL_CODE_MAX_ATTEMPTS,
  USER_SEARCH_DEFAULT_LIMIT,
  userService,
} from '../../services/user.service';
import { userRepository } from '../../repositories/user.repository';
import { tokenRepository } from '../../repositories/token.repository';
import { settingsRepository } from '../../repositories/settings.repository';
import { sendMail } from '../../config/mailer';
import { env } from '../../config/env';
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnprocessableError,
} from '../../errors';
import { hashRefreshToken, refreshTokenFor } from '../helpers/tokens';

vi.mock('../../repositories/user.repository', () => ({
  userRepository: {
    createUser: vi.fn(),
    replaceUnverified: vi.fn(),
    updateUser: vi.fn(),
    findCredentialsByUsername: vi.fn(),
    findCredentialsById: vi.fn(),
    updatePassword: vi.fn(),
    deleteStaleUnverified: vi.fn(),
    deleteUnverified: vi.fn(),
    useEmailCode: vi.fn(),
    replaceEmailCode: vi.fn(),
    deleteUserWithContent: vi.fn(),
    findById: vi.fn(),
    searchUsers: vi.fn(),
    searchUsersWithRoles: vi.fn(),
    setRole: vi.fn(),
  },
}));

vi.mock('../../repositories/token.repository', () => ({
  tokenRepository: {
    saveRefreshToken: vi.fn(),
    findRefreshToken: vi.fn(),
    markRefreshTokenRotated: vi.fn(),
    revokeRefreshToken: vi.fn(),
    revokeTokenFamily: vi.fn(),
    revokeExpiredTokens: vi.fn(),
  },
}));

vi.mock('../../repositories/settings.repository', () => ({
  settingsRepository: { getSettings: vi.fn() },
}));

vi.mock('../../config/mailer', () => ({ sendMail: vi.fn() }));

const users = vi.mocked(userRepository);
const tokens = vi.mocked(tokenRepository);
const settings = vi.mocked(settingsRepository);
const mail = vi.mocked(sendMail);

const NOW = new Date('2026-01-01T12:00:00.000Z');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const storedToken = (
  token: string,
  userId: number,
  { expiresAt = new Date(NOW.getTime() + DAY), revoked = false } = {},
) => ({
  id: 1n,
  tokenHash: hashRefreshToken(token),
  userId,
  expiresAt,
  createdAt: NOW,
  revoked,
  familyId: 'family-a',
});

/** Alice's credentials as the repository returns them: confirmed unless `emailVerifiedAt` says otherwise. */
const loginCredentials = async ({
  emailVerifiedAt = NOW,
}: { emailVerifiedAt?: Date | null } = {}) => ({
  id: 7,
  uuid: 'u-7',
  password: await bcrypt.hash('Correct-Horse-7', 4),
  email: 'alice@example.com',
  emailVerifiedAt,
});

/** The code in the email sent last, and the email itself. */
const sentEmail = () => {
  const email = mail.mock.calls.at(-1)![0];
  return { ...email, code: /\b\d{8}\b/.exec(email.subject)![0] };
};

/** The stored form of a code that confirms an email address. */
const hashEmailCode = (code: string) => hashRefreshToken(`email-code:${code}`);

const requireEmailVerification = () =>
  settings.getSettings.mockResolvedValue({
    registrationEnabled: true,
    emailVerificationRequired: true,
  });

beforeEach(() => {
  vi.resetAllMocks();
  settings.getSettings.mockResolvedValue({
    registrationEnabled: true,
    emailVerificationRequired: false,
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('UserService.register', () => {
  const input = {
    username: 'alice',
    password: 'Correct-Horse-7',
    email: 'alice@example.com',
    displayName: 'Alice',
  };

  it('rejects the username of a confirmed account, even with its password, after running bcrypt', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await loginCredentials());
    const compare = vi.spyOn(bcrypt, 'compare');

    try {
      await expect(userService.register(input)).rejects.toThrow(
        new ConflictError('USERNAME_TAKEN', 'Username is already taken'),
      );
      expect(compare).toHaveBeenCalledWith('Correct-Horse-7', DUMMY_PASSWORD_HASH);
      expect(users.replaceUnverified).not.toHaveBeenCalled();
      expect(users.createUser).not.toHaveBeenCalled();
    } finally {
      compare.mockRestore();
    }
  });

  it('rejects a password longer than 72 bytes before touching the repository', async () => {
    await expect(userService.register({ ...input, password: 'ł'.repeat(37) })).rejects.toThrow(
      ValidateError,
    );
    expect(users.findCredentialsByUsername).not.toHaveBeenCalled();
    expect(users.createUser).not.toHaveBeenCalled();
  });

  it('stores a bcrypt hash and returns the created user', async () => {
    const created = { uuid: 'u-1', username: 'alice' };
    users.findCredentialsByUsername.mockResolvedValue(null);
    users.createUser.mockResolvedValue(created as never);

    const result = await userService.register(input);

    expect(result).toBe(created);
    const data = users.createUser.mock.calls[0][0];
    expect(data).toMatchObject({
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice',
    });
    expect(data.password).not.toBe('Correct-Horse-7');
    expect(await bcrypt.compare('Correct-Horse-7', data.password)).toBe(true);
    expect(bcrypt.getRounds(data.password)).toBe(BCRYPT_COST);
  });

  it('checks and stores the username in Unicode NFC', async () => {
    users.findCredentialsByUsername.mockResolvedValue(null);
    users.createUser.mockResolvedValue({} as never);

    // 'e' followed by a combining acute accent: NFC makes it the single code point 'é'.
    await userService.register({ ...input, username: 'Rene\u0301' });

    expect(users.findCredentialsByUsername).toHaveBeenCalledWith('Ren\u00e9');
    expect(users.createUser.mock.calls[0][0].username).toBe('Ren\u00e9');
  });

  it('refuses with a ForbiddenError when registration is turned off, before hashing', async () => {
    settings.getSettings.mockResolvedValue({
      registrationEnabled: false,
      emailVerificationRequired: false,
    });
    const hash = vi.spyOn(bcrypt, 'hash');

    try {
      await expect(userService.register(input)).rejects.toThrow(
        new ForbiddenError('REGISTRATION_CLOSED', 'Registration is turned off'),
      );
      expect(hash).not.toHaveBeenCalled();
      expect(users.findCredentialsByUsername).not.toHaveBeenCalled();
      expect(users.createUser).not.toHaveBeenCalled();
    } finally {
      hash.mockRestore();
    }
  });

  it('creates a confirmed account and sends nothing while confirmation is not required', async () => {
    users.findCredentialsByUsername.mockResolvedValue(null);
    users.createUser.mockResolvedValue({} as never);

    await userService.register(input);

    expect(users.createUser.mock.calls[0][0]).not.toHaveProperty('emailVerifiedAt');
    expect(users.deleteStaleUnverified).not.toHaveBeenCalled();
    expect(mail).not.toHaveBeenCalled();
  });

  describe('while email addresses must be confirmed', () => {
    beforeEach(() => {
      requireEmailVerification();
      users.findCredentialsByUsername.mockResolvedValue(null);
    });

    it('creates the account unconfirmed, with only an HMAC of the code it emails', async () => {
      const created = { uuid: 'u-1', username: 'alice' };
      users.createUser.mockResolvedValue(created as never);

      expect(await userService.register(input)).toBe(created);

      const { to, subject, text, code } = sentEmail();
      expect(to).toBe('alice@example.com');
      expect(subject).toBe(`Your Memotag code: ${code}`);
      expect(text).toContain('valid for 15 minutes');
      expect(users.createUser.mock.calls[0][0]).toMatchObject({
        username: 'alice',
        emailVerifiedAt: null,
        emailCodeHash: hashEmailCode(code),
        emailCodeExpiresAt: new Date(NOW.getTime() + 15 * MINUTE),
      });
    });

    it('emails the code in Polish when asked to', async () => {
      users.createUser.mockResolvedValue({} as never);

      await userService.register({ ...input, language: 'pl' });

      const { subject, text, code } = sentEmail();
      expect(subject).toBe(`Twój kod do Memotag: ${code}`);
      expect(text).toContain('Jest ważny przez 15 minut.');
    });

    it('first frees the username and email of accounts left unconfirmed for a day', async () => {
      users.createUser.mockResolvedValue({} as never);

      await userService.register({ ...input, email: 'Alice@Example.com' });

      expect(users.deleteStaleUnverified).toHaveBeenCalledWith(
        'alice',
        'alice@example.com',
        new Date(NOW.getTime() - DAY),
      );
      expect(users.deleteStaleUnverified.mock.invocationCallOrder[0]).toBeLessThan(
        users.findCredentialsByUsername.mock.invocationCallOrder[0],
      );
    });

    it('replaces an unconfirmed account when the password is its own', async () => {
      const created = { uuid: 'u-1', username: 'alice' };
      users.findCredentialsByUsername.mockResolvedValue(
        await loginCredentials({ emailVerifiedAt: null }),
      );
      users.replaceUnverified.mockResolvedValue(created as never);

      expect(await userService.register({ ...input, email: 'right@example.com' })).toBe(created);

      const { to, code } = sentEmail();
      expect(to).toBe('right@example.com');
      expect(users.replaceUnverified).toHaveBeenCalledExactlyOnceWith(
        'u-7',
        expect.objectContaining({
          username: 'alice',
          email: 'right@example.com',
          emailVerifiedAt: null,
          emailCodeHash: hashEmailCode(code),
        }),
      );
      expect(users.createUser).not.toHaveBeenCalled();
    });

    it.each([true, false])(
      'keeps the account when the email is the same too, emailing a code only if one is due (%s)',
      async (due) => {
        const updated = { uuid: 'u-7', username: 'alice' };
        users.findCredentialsByUsername.mockResolvedValue(
          await loginCredentials({ emailVerifiedAt: null }),
        );
        users.updateUser.mockResolvedValue(updated as never);
        users.replaceEmailCode.mockResolvedValue(due);

        expect(await userService.register({ ...input, email: 'Alice@Example.com' })).toBe(updated);

        expect(users.updateUser).toHaveBeenCalledWith(7, { displayName: 'Alice' });
        expect(users.replaceEmailCode).toHaveBeenCalledWith(
          7,
          expect.any(String),
          new Date(NOW.getTime() + 15 * MINUTE),
          new Date(NOW.getTime() + 14 * MINUTE),
        );
        expect(mail).toHaveBeenCalledTimes(due ? 1 : 0);
        expect(users.replaceUnverified).not.toHaveBeenCalled();
        expect(users.deleteUnverified).not.toHaveBeenCalled();
      },
    );

    it('removes a kept account as well when its new code cannot be sent', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      users.findCredentialsByUsername.mockResolvedValue(
        await loginCredentials({ emailVerifiedAt: null }),
      );
      users.updateUser.mockResolvedValue({ uuid: 'u-7' } as never);
      users.replaceEmailCode.mockResolvedValue(true);
      mail.mockRejectedValue(new Error('connect ECONNREFUSED'));

      await expect(userService.register(input)).rejects.toThrow(ServiceUnavailableError);
      expect(users.deleteUnverified).toHaveBeenCalledExactlyOnceWith('u-7');
    });

    it('keeps an unconfirmed account when the password is not its own', async () => {
      users.findCredentialsByUsername.mockResolvedValue(
        await loginCredentials({ emailVerifiedAt: null }),
      );

      await expect(userService.register({ ...input, password: 'Wrong-Secret-9' })).rejects.toThrow(
        new ConflictError('USERNAME_TAKEN', 'Username is already taken'),
      );
      expect(users.replaceUnverified).not.toHaveBeenCalled();
      expect(users.createUser).not.toHaveBeenCalled();
      expect(mail).not.toHaveBeenCalled();
    });

    it('removes the account again and answers 503 when the email cannot be sent', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      users.createUser.mockResolvedValue({ uuid: 'u-1' } as never);
      mail.mockRejectedValue(new Error('connect ECONNREFUSED'));

      await expect(userService.register(input)).rejects.toThrow(
        new ServiceUnavailableError(
          'EMAIL_SEND_FAILED',
          'The email with the code could not be sent, please try again later',
        ),
      );
      expect(users.deleteUnverified).toHaveBeenCalledExactlyOnceWith('u-1');
      expect(error).toHaveBeenCalled();
    });
  });

  it('still reports invalid input when registration is turned off', async () => {
    settings.getSettings.mockResolvedValue({
      registrationEnabled: false,
      emailVerificationRequired: false,
    });

    await expect(userService.register({ ...input, password: '\u0142'.repeat(37) })).rejects.toThrow(
      ValidateError,
    );
  });

  it.each([
    ['without a digit', 'Correct-Horse-Seven', ValidateError],
    ['with the username in it', 'Hi-Alice-2024', ValidateError],
    ['that is a common one', 'Password123!', UnprocessableError],
  ])('rejects a password %s before touching the repository', async (_label, password, error) => {
    await expect(userService.register({ ...input, password })).rejects.toThrow(error);
    expect(users.findCredentialsByUsername).not.toHaveBeenCalled();
  });

  describe('while the breach check is on', () => {
    const fetchMock = vi.fn<typeof fetch>();
    const sha1 = crypto.createHash('sha1').update('Correct-Horse-7').digest('hex').toUpperCase();

    beforeEach(() => {
      env.passwordBreachCheck = true;
      vi.stubGlobal('fetch', fetchMock);
      fetchMock.mockImplementation(async () => new Response(`${sha1.slice(5)}:12\r\n`));
    });

    afterEach(() => {
      env.passwordBreachCheck = false;
      vi.unstubAllGlobals();
    });

    it('refuses a breached password and creates nothing', async () => {
      users.findCredentialsByUsername.mockResolvedValue(null);

      await expect(userService.register(input)).rejects.toThrow(
        new UnprocessableError(
          'PASSWORD_BREACHED',
          'This password has appeared in a data breach, please choose another one',
        ),
      );
      expect(users.createUser).not.toHaveBeenCalled();
    });

    it('asks nobody when registration is turned off or the username is taken', async () => {
      users.findCredentialsByUsername.mockResolvedValue(await loginCredentials());
      await expect(userService.register(input)).rejects.toThrow(ConflictError);

      settings.getSettings.mockResolvedValue({
        registrationEnabled: false,
        emailVerificationRequired: false,
      });
      await expect(userService.register(input)).rejects.toThrow(ForbiddenError);

      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe('UserService.login', () => {
  const credentials = loginCredentials;

  it('rejects an unknown user', async () => {
    users.findCredentialsByUsername.mockResolvedValue(null);

    await expect(userService.login({ username: 'ghost', password: 'x' })).rejects.toThrow(
      new AuthError('INVALID_CREDENTIALS', 'Invalid credentials'),
    );
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('still runs bcrypt for an unknown user, so it takes as long as a wrong password', async () => {
    users.findCredentialsByUsername.mockResolvedValue(null);
    const compare = vi.spyOn(bcrypt, 'compare');

    try {
      await expect(userService.login({ username: 'ghost', password: 'x' })).rejects.toThrow(
        AuthError,
      );
      expect(compare).toHaveBeenCalledWith('x', DUMMY_PASSWORD_HASH);
    } finally {
      compare.mockRestore();
    }
  });

  it('uses a dummy hash that is valid and as costly as a stored password hash', () => {
    expect(bcrypt.getRounds(DUMMY_PASSWORD_HASH)).toBe(BCRYPT_COST);
  });

  it('makes the dummy hash at a configured cost other than the default', async () => {
    vi.resetModules();
    vi.stubEnv('BCRYPT_COST', '4');
    try {
      const service = await import('../../services/user.service');

      expect(service.BCRYPT_COST).toBe(4);
      expect(bcrypt.getRounds(service.DUMMY_PASSWORD_HASH)).toBe(4);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('rejects a password longer than 72 bytes before looking up the user', async () => {
    await expect(
      userService.login({ username: 'alice', password: 'ł'.repeat(37) }),
    ).rejects.toThrow(ValidateError);
    expect(users.findCredentialsByUsername).not.toHaveBeenCalled();
  });

  it('looks the username up in Unicode NFC', async () => {
    users.findCredentialsByUsername.mockResolvedValue(null);

    await expect(
      userService.login({ username: 'Rene\u0301', password: 'Correct-Horse-7' }),
    ).rejects.toThrow(AuthError);
    expect(users.findCredentialsByUsername).toHaveBeenCalledWith('Ren\u00e9');
  });

  it('rejects a wrong password with the same message as an unknown user', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await credentials());

    await expect(userService.login({ username: 'alice', password: 'wrong' })).rejects.toThrow(
      new AuthError('INVALID_CREDENTIALS', 'Invalid credentials'),
    );
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('issues tokens and stores only the refresh token hash', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await credentials());

    const result = await userService.login({ username: 'alice', password: 'Correct-Horse-7' });

    const access = jwt.verify(result.accessToken, process.env.JWT_SECRET!) as JwtPayload;
    const refresh = jwt.verify(result.refreshToken, process.env.JWT_REFRESH_SECRET!) as JwtPayload;
    expect(access.sub).toBe('7');
    expect(refresh.sub).toBe('7');
    expect(access.jti).toEqual(expect.any(String));
    expect(refresh.jti).toEqual(expect.any(String));
    expect(jwt.decode(result.accessToken, { complete: true })?.header.alg).toBe('HS256');
    expect(jwt.decode(result.refreshToken, { complete: true })?.header.alg).toBe('HS256');

    expect(result.accessTokenExpiresOn).toBe(NOW.getTime() + 5 * MINUTE);
    expect(result.refreshTokenExpiresOn).toBe(NOW.getTime() + 7 * DAY);

    expect(tokens.saveRefreshToken).toHaveBeenCalledWith(
      7,
      hashRefreshToken(result.refreshToken),
      new Date(NOW.getTime() + 7 * DAY),
      expect.stringMatching(UUID),
    );
  });

  it('starts a new token family for every login', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await credentials());

    await userService.login({ username: 'alice', password: 'Correct-Horse-7' });
    await userService.login({ username: 'alice', password: 'Correct-Horse-7' });

    const [first, second] = tokens.saveRefreshToken.mock.calls.map((call) => call[3]);
    expect(first).not.toBe(second);
  });

  it('refuses an unconfirmed account with the right password, issuing no tokens', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await credentials({ emailVerifiedAt: null }));

    await expect(
      userService.login({ username: 'alice', password: 'Correct-Horse-7' }),
    ).rejects.toThrow(
      new ForbiddenError(
        'EMAIL_NOT_VERIFIED',
        'Please confirm your email address with the code sent to it',
      ),
    );
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('answers a wrong password to an unconfirmed account like any wrong password', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await credentials({ emailVerifiedAt: null }));

    await expect(userService.login({ username: 'alice', password: 'wrong' })).rejects.toThrow(
      new AuthError('INVALID_CREDENTIALS', 'Invalid credentials'),
    );
  });
});

describe('UserService.verifyEmail', () => {
  const request = { username: 'alice', password: 'Correct-Horse-7', code: '01234567' };

  it('rejects wrong credentials before looking at the code', async () => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );

    await expect(userService.verifyEmail({ ...request, password: 'wrong' })).rejects.toThrow(
      new AuthError('INVALID_CREDENTIALS', 'Invalid credentials'),
    );
    expect(users.useEmailCode).not.toHaveBeenCalled();
  });

  it('confirms the address with the code and logs in', async () => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );
    users.useEmailCode.mockResolvedValue('VERIFIED');

    const result = await userService.verifyEmail(request);

    expect(users.useEmailCode).toHaveBeenCalledWith(
      7,
      hashEmailCode('01234567'),
      EMAIL_CODE_MAX_ATTEMPTS,
    );
    expect(EMAIL_CODE_MAX_ATTEMPTS).toBe(5);
    expect(result.accessToken).toEqual(expect.any(String));
    expect(tokens.saveRefreshToken).toHaveBeenCalledOnce();
  });

  it('just logs in an account that is already confirmed', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await loginCredentials());

    await userService.verifyEmail(request);

    expect(users.useEmailCode).not.toHaveBeenCalled();
    expect(tokens.saveRefreshToken).toHaveBeenCalledOnce();
  });

  it.each([
    ['INVALID', new ForbiddenError('VERIFICATION_CODE_INVALID', 'The code is incorrect')],
    [
      'EXPIRED',
      new ForbiddenError(
        'VERIFICATION_CODE_EXPIRED',
        'The code is no longer valid, please request a new one',
      ),
    ],
  ] as const)('answers a code that is %s with a ForbiddenError', async (result, error) => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );
    users.useEmailCode.mockResolvedValue(result);

    await expect(userService.verifyEmail(request)).rejects.toThrow(error);
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });
});

describe('UserService.resendVerificationCode', () => {
  const request = { username: 'alice', password: 'Correct-Horse-7' };

  it('rejects wrong credentials without sending anything', async () => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );

    await expect(
      userService.resendVerificationCode({ ...request, password: 'wrong' }),
    ).rejects.toThrow(AuthError);
    expect(users.replaceEmailCode).not.toHaveBeenCalled();
    expect(mail).not.toHaveBeenCalled();
  });

  it('replaces the code and emails the new one, unless one went out within a minute', async () => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );
    users.replaceEmailCode.mockResolvedValue(true);

    await userService.resendVerificationCode({ ...request, language: 'pl' });

    const { to, subject, code } = sentEmail();
    expect(to).toBe('alice@example.com');
    expect(subject).toBe(`Twój kod do Memotag: ${code}`);
    expect(users.replaceEmailCode).toHaveBeenCalledWith(
      7,
      hashEmailCode(code),
      new Date(NOW.getTime() + 15 * MINUTE),
      new Date(NOW.getTime() + 14 * MINUTE),
    );
  });

  it('sends nothing when the last code went out less than a minute ago', async () => {
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );
    users.replaceEmailCode.mockResolvedValue(false);

    await expect(userService.resendVerificationCode(request)).resolves.toBeUndefined();
    expect(mail).not.toHaveBeenCalled();
  });

  it('does nothing for an account that is already confirmed', async () => {
    users.findCredentialsByUsername.mockResolvedValue(await loginCredentials());

    await userService.resendVerificationCode(request);

    expect(users.replaceEmailCode).not.toHaveBeenCalled();
    expect(mail).not.toHaveBeenCalled();
  });

  it('answers 503 when the email cannot be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    users.findCredentialsByUsername.mockResolvedValue(
      await loginCredentials({ emailVerifiedAt: null }),
    );
    users.replaceEmailCode.mockResolvedValue(true);
    mail.mockRejectedValue(new Error('535 Authentication failed'));

    await expect(userService.resendVerificationCode(request)).rejects.toThrow(
      ServiceUnavailableError,
    );
  });
});

describe('UserService.refreshAccessToken', () => {
  it('rejects a token that fails verification without touching storage', async () => {
    await expect(userService.refreshAccessToken('not-a-jwt')).rejects.toThrow(AuthError);
    expect(tokens.findRefreshToken).not.toHaveBeenCalled();
  });

  it('rejects a correctly signed token without a subject', async () => {
    const token = jwt.sign({ purpose: 'refresh' }, process.env.JWT_REFRESH_SECRET!);

    await expect(userService.refreshAccessToken(token)).rejects.toThrow(
      new AuthError('REFRESH_TOKEN_INVALID', 'Invalid or expired refresh token'),
    );
    expect(tokens.findRefreshToken).not.toHaveBeenCalled();
  });

  it('rejects a token that is not stored', async () => {
    tokens.findRefreshToken.mockResolvedValue(null);

    await expect(userService.refreshAccessToken(refreshTokenFor(1))).rejects.toThrow(AuthError);
    expect(tokens.revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('revokes and rejects a token stored for a different user', async () => {
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 2));

    await expect(userService.refreshAccessToken(token)).rejects.toThrow(
      new AuthError('REFRESH_TOKEN_INVALID', 'Refresh token does not belong to the user'),
    );
    expect(tokens.revokeRefreshToken).toHaveBeenCalledWith(hashRefreshToken(token));
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('revokes and rejects a token whose stored expiry has passed', async () => {
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(
      storedToken(token, 1, { expiresAt: new Date(NOW.getTime() - 1) }),
    );

    await expect(userService.refreshAccessToken(token)).rejects.toThrow(
      new AuthError('REFRESH_TOKEN_EXPIRED', 'Refresh token expired'),
    );
    expect(tokens.revokeRefreshToken).toHaveBeenCalledWith(hashRefreshToken(token));
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('revokes the whole family and rejects a token that was already rotated', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 1, { revoked: true }));
    tokens.revokeTokenFamily.mockResolvedValue({ count: 3 });

    await expect(userService.refreshAccessToken(token)).rejects.toThrow(
      new AuthError('REFRESH_TOKEN_REUSED', 'Refresh token has already been used'),
    );
    expect(tokens.revokeTokenFamily).toHaveBeenCalledWith('family-a');
    expect(tokens.markRefreshTokenRotated).not.toHaveBeenCalled();
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('reuse detected for user 1'));
  });

  it('rejects, without revoking the family, a token that a concurrent request already rotated', async () => {
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 1));
    tokens.markRefreshTokenRotated.mockResolvedValue(false);

    await expect(userService.refreshAccessToken(token)).rejects.toThrow(
      new AuthError('REFRESH_TOKEN_REUSED', 'Refresh token has already been used'),
    );
    expect(tokens.revokeTokenFamily).not.toHaveBeenCalled();
    expect(tokens.saveRefreshToken).not.toHaveBeenCalled();
  });

  it('marks the old token as rotated and issues a new pair in the same family', async () => {
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 1));
    tokens.markRefreshTokenRotated.mockResolvedValue(true);

    const result = await userService.refreshAccessToken(token);

    expect(tokens.findRefreshToken).toHaveBeenCalledWith(hashRefreshToken(token));
    expect(tokens.markRefreshTokenRotated).toHaveBeenCalledWith(hashRefreshToken(token));
    expect(tokens.revokeRefreshToken).not.toHaveBeenCalled();
    expect(result.refreshToken).not.toBe(token);
    expect(tokens.saveRefreshToken).toHaveBeenCalledWith(
      1,
      hashRefreshToken(result.refreshToken),
      expect.any(Date),
      'family-a',
    );
  });
});

describe('UserService.logout', () => {
  it('rejects an invalid token without touching storage', async () => {
    await expect(userService.logout('not-a-jwt')).rejects.toThrow(AuthError);
    expect(tokens.findRefreshToken).not.toHaveBeenCalled();
    expect(tokens.revokeTokenFamily).not.toHaveBeenCalled();
  });

  it('revokes the whole family of the token', async () => {
    const token = refreshTokenFor(1);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 1));
    tokens.revokeTokenFamily.mockResolvedValue({ count: 2 });

    await userService.logout(token);

    expect(tokens.findRefreshToken).toHaveBeenCalledWith(hashRefreshToken(token));
    expect(tokens.revokeTokenFamily).toHaveBeenCalledWith('family-a');
  });

  it('succeeds when the token was already revoked', async () => {
    tokens.findRefreshToken.mockResolvedValue(null);

    await expect(userService.logout(refreshTokenFor(1))).resolves.toBeUndefined();
    expect(tokens.revokeTokenFamily).not.toHaveBeenCalled();
  });
});

describe('UserService.revokeExpiredTokens', () => {
  it('revokes expired tokens for an admin', async () => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);

    await userService.revokeExpiredTokens(1);

    expect(users.findById).toHaveBeenCalledWith(1);
    expect(tokens.revokeExpiredTokens).toHaveBeenCalledOnce();
  });

  it.each([
    ['a USER', { role: 'USER' }],
    ['a MOD', { role: 'MOD' }],
    ['a deleted user', null],
  ])('forbids %s', async (_label, user) => {
    users.findById.mockResolvedValue(user as never);

    await expect(userService.revokeExpiredTokens(1)).rejects.toThrow(ForbiddenError);
    expect(tokens.revokeExpiredTokens).not.toHaveBeenCalled();
  });
});

/** Alice's credentials as `findCredentialsById` returns them. */
const credentials = async () => ({
  id: 7,
  password: await bcrypt.hash('Correct-Horse-7', 4),
  username: 'alice',
  email: 'alice@example.com',
});

describe('UserService.deleteAccount', () => {
  it('deletes the account when the password matches', async () => {
    users.findCredentialsById.mockResolvedValue(await credentials());
    users.deleteUserWithContent.mockResolvedValue(true);

    await expect(userService.deleteAccount(7, 'Correct-Horse-7')).resolves.toBeUndefined();
    expect(users.findCredentialsById).toHaveBeenCalledWith(7);
    expect(users.deleteUserWithContent).toHaveBeenCalledWith(7);
  });

  it('rejects a wrong password with a ForbiddenError and deletes nothing', async () => {
    users.findCredentialsById.mockResolvedValue(await credentials());

    await expect(userService.deleteAccount(7, 'wrong')).rejects.toThrow(
      new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password'),
    );
    expect(users.deleteUserWithContent).not.toHaveBeenCalled();
  });

  it('rejects a password longer than 72 bytes before looking up the user', async () => {
    await expect(userService.deleteAccount(7, 'ł'.repeat(37))).rejects.toThrow(ValidateError);
    expect(users.findCredentialsById).not.toHaveBeenCalled();
  });

  it('answers NotFoundError for a user that is gone, after still running bcrypt', async () => {
    users.findCredentialsById.mockResolvedValue(null);
    const compare = vi.spyOn(bcrypt, 'compare');

    try {
      await expect(userService.deleteAccount(7, 'Correct-Horse-7')).rejects.toThrow(
        new NotFoundError('USER_NOT_FOUND', 'User not found'),
      );
      expect(compare).toHaveBeenCalledWith('Correct-Horse-7', DUMMY_PASSWORD_HASH);
      expect(users.deleteUserWithContent).not.toHaveBeenCalled();
    } finally {
      compare.mockRestore();
    }
  });

  it('answers NotFoundError when a concurrent request deleted the user first', async () => {
    users.findCredentialsById.mockResolvedValue(await credentials());
    users.deleteUserWithContent.mockResolvedValue(false);

    await expect(userService.deleteAccount(7, 'Correct-Horse-7')).rejects.toThrow(
      new NotFoundError('USER_NOT_FOUND', 'User not found'),
    );
  });
});

describe('UserService.changePassword', () => {
  const request = { currentPassword: 'Correct-Horse-7', newPassword: 'Battery-Staple-9' };

  beforeEach(async () => {
    users.findCredentialsById.mockResolvedValue(await credentials());
    users.updatePassword.mockResolvedValue(true);
  });

  /** The hash and sign-out the password was stored with. */
  const stored = () => {
    const [id, hash, signOut] = users.updatePassword.mock.calls[0];
    return { id, hash, signOut };
  };

  it('stores a bcrypt hash of the new password and keeps only the login of the cookie', async () => {
    const token = refreshTokenFor(7);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 7));

    await expect(userService.changePassword(7, request, token)).resolves.toBeUndefined();

    expect(tokens.findRefreshToken).toHaveBeenCalledWith(hashRefreshToken(token));
    const { id, hash, signOut } = stored();
    expect(id).toBe(7);
    expect(await bcrypt.compare('Battery-Staple-9', hash)).toBe(true);
    expect(bcrypt.getRounds(hash)).toBe(BCRYPT_COST);
    expect(signOut).toEqual({ keepFamilyId: 'family-a' });
  });

  it('keeps the login of a rotated token: another tab may have refreshed meanwhile', async () => {
    const token = refreshTokenFor(7);
    tokens.findRefreshToken.mockResolvedValue(storedToken(token, 7, { revoked: true }));

    await userService.changePassword(7, request, token);

    expect(stored().signOut).toEqual({ keepFamilyId: 'family-a' });
  });

  it.each([
    ['without a cookie', undefined, null],
    ['with a cookie the API never stored', refreshTokenFor(7), null],
    ['with another user’s cookie', refreshTokenFor(8), storedToken('t', 8)],
  ])('ends every login %s', async (_label, token, found) => {
    tokens.findRefreshToken.mockResolvedValue(found);

    await userService.changePassword(7, request, token);

    expect(stored().signOut).toEqual({ keepFamilyId: null });
  });

  it('keeps every login when asked not to sign out other devices', async () => {
    await userService.changePassword(7, { ...request, signOutOtherDevices: false }, 'cookie');

    expect(stored().signOut).toBeUndefined();
    expect(tokens.findRefreshToken).not.toHaveBeenCalled();
  });

  it('emails the account once the new password is stored, in English unless asked', async () => {
    await userService.changePassword(7, request);

    expect(mail).toHaveBeenCalledExactlyOnceWith({
      to: 'alice@example.com',
      subject: 'Your Memotag password was changed',
      text:
        'The password of your Memotag account @alice was changed on 2026-01-01 at 12:00 UTC.\n\n' +
        'Your other devices were signed out; the one it was changed on stays signed in.\n\n' +
        "If you didn't change it, someone else knows your password: reply to this email, and " +
        'we will help you get your account back.\n',
    });
    expect(users.updatePassword.mock.invocationCallOrder[0]).toBeLessThan(
      mail.mock.invocationCallOrder[0],
    );
  });

  it('emails in Polish when asked, saying the other devices stay signed in', async () => {
    await userService.changePassword(7, {
      ...request,
      signOutOtherDevices: false,
      language: 'pl',
    });

    expect(mail).toHaveBeenCalledExactlyOnceWith({
      to: 'alice@example.com',
      subject: 'Hasło do Twojego konta Memotag zostało zmienione',
      text:
        'Hasło do Twojego konta Memotag @alice zostało zmienione 2026-01-01 o 12:00 UTC.\n\n' +
        'Twoje pozostałe urządzenia pozostają zalogowane.\n\n' +
        'Jeśli to nie była Twoja zmiana, ktoś inny zna Twoje hasło: odpowiedz na tę ' +
        'wiadomość, a pomożemy Ci odzyskać konto.\n',
    });
  });

  it('still changes the password when the email cannot be sent', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    mail.mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(userService.changePassword(7, request)).resolves.toBeUndefined();
    expect(users.updatePassword).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalled();
  });

  it('rejects a wrong current password with a ForbiddenError and changes nothing', async () => {
    await expect(
      userService.changePassword(7, { ...request, currentPassword: 'wrong' }),
    ).rejects.toThrow(new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password'));
    expect(users.updatePassword).not.toHaveBeenCalled();
    expect(mail).not.toHaveBeenCalled();
  });

  it('checks the new password as at registration, before the current one', async () => {
    await expect(
      userService.changePassword(7, { currentPassword: 'wrong', newPassword: 'Hi-alice-2024' }),
    ).rejects.toThrow(ValidateError);
    await expect(
      userService.changePassword(7, { ...request, newPassword: 'Password123!' }),
    ).rejects.toThrow(UnprocessableError);
    expect(users.updatePassword).not.toHaveBeenCalled();
  });

  it.each([
    ['currentPassword', { ...request, currentPassword: 'ł'.repeat(37) }],
    ['newPassword', { ...request, newPassword: `Aa1-${'ł'.repeat(35)}` }],
  ])('rejects a %s longer than 72 bytes before looking up the user', async (field, body) => {
    const error = await userService.changePassword(7, body).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ValidateError);
    expect(Object.keys((error as ValidateError).fields)).toEqual([`body.${field}`]);
    expect(users.findCredentialsById).not.toHaveBeenCalled();
  });

  it('refuses a breached new password while the check is on', async () => {
    env.passwordBreachCheck = true;
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const sha1 = crypto.createHash('sha1').update('Battery-Staple-9').digest('hex').toUpperCase();
    fetchMock.mockResolvedValue(new Response(`${sha1.slice(5)}:12\r\n`));

    try {
      await expect(userService.changePassword(7, request)).rejects.toThrow(
        new UnprocessableError(
          'PASSWORD_BREACHED',
          'This password has appeared in a data breach, please choose another one',
        ),
      );
      expect(users.updatePassword).not.toHaveBeenCalled();
    } finally {
      env.passwordBreachCheck = false;
      vi.unstubAllGlobals();
    }
  });

  it('answers NotFoundError for a user that is gone, after still running bcrypt', async () => {
    users.findCredentialsById.mockResolvedValue(null);
    const compare = vi.spyOn(bcrypt, 'compare');

    try {
      await expect(userService.changePassword(7, request)).rejects.toThrow(
        new NotFoundError('USER_NOT_FOUND', 'User not found'),
      );
      expect(compare).toHaveBeenCalledWith('Correct-Horse-7', DUMMY_PASSWORD_HASH);
    } finally {
      compare.mockRestore();
    }
  });

  it('answers NotFoundError when a concurrent request deleted the user first', async () => {
    users.updatePassword.mockResolvedValue(false);

    await expect(userService.changePassword(7, request)).rejects.toThrow(
      new NotFoundError('USER_NOT_FOUND', 'User not found'),
    );
    expect(mail).not.toHaveBeenCalled();
  });
});

describe('UserService.getProfile', () => {
  it('returns the public user from the repository', async () => {
    const user = { uuid: 'u-1', username: 'alice' };
    users.findById.mockResolvedValue(user as never);

    expect(await userService.getProfile(1)).toBe(user);
    expect(users.findById).toHaveBeenCalledWith(1);
  });

  it('answers NotFoundError for a user that is gone', async () => {
    users.findById.mockResolvedValue(null);

    await expect(userService.getProfile(1)).rejects.toThrow(
      new NotFoundError('USER_NOT_FOUND', 'User not found'),
    );
  });
});

describe('UserService.searchUsers', () => {
  it('excludes the caller and applies the default limit and offset', async () => {
    const found = [{ uuid: 'u-2', username: 'bob', displayName: null }];
    users.searchUsers.mockResolvedValue(found);

    expect(await userService.searchUsers(1)).toBe(found);
    expect(users.searchUsers).toHaveBeenCalledWith({
      excludeId: 1,
      search: undefined,
      limit: USER_SEARCH_DEFAULT_LIMIT,
      offset: 0,
    });
    expect(USER_SEARCH_DEFAULT_LIMIT).toBe(20);
  });

  it('passes the search, limit and offset through', async () => {
    users.searchUsers.mockResolvedValue([]);

    await userService.searchUsers(7, { search: 'bo', limit: 5, offset: 15 });

    expect(users.searchUsers).toHaveBeenCalledWith({
      excludeId: 7,
      search: 'bo',
      limit: 5,
      offset: 15,
    });
  });
});

describe('UserService.listUserRoles', () => {
  it('lists users with roles for an admin, with the default limit and offset', async () => {
    const found = [{ uuid: 'u-2', username: 'bob', displayName: null, role: 'MOD' as const }];
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
    users.searchUsersWithRoles.mockResolvedValue(found);

    expect(await userService.listUserRoles(1)).toBe(found);
    expect(users.searchUsersWithRoles).toHaveBeenCalledWith({
      search: undefined,
      limit: USER_SEARCH_DEFAULT_LIMIT,
      offset: 0,
    });
  });

  it.each([
    ['a USER', { role: 'USER' }],
    ['a MOD', { role: 'MOD' }],
    ['a deleted user', null],
  ])('forbids %s', async (_label, user) => {
    users.findById.mockResolvedValue(user as never);

    await expect(userService.listUserRoles(1, { search: 'bo' })).rejects.toThrow(
      new ForbiddenError('ROLES_ADMIN_ONLY', 'Only admins can manage global roles'),
    );
    expect(users.searchUsersWithRoles).not.toHaveBeenCalled();
  });
});

describe('UserService.setUserRole', () => {
  beforeEach(() => {
    users.findById.mockResolvedValue({ role: 'ADMIN' } as never);
  });

  it('returns the user with the new role', async () => {
    const bob = { uuid: 'u-2', username: 'bob', displayName: null, role: 'MOD' as const };
    users.setRole.mockResolvedValue(bob);

    expect(await userService.setUserRole(1, 'u-2', 'MOD')).toBe(bob);
    expect(users.setRole).toHaveBeenCalledWith('u-2', 'MOD');
  });

  it('answers NotFoundError for an unknown user', async () => {
    users.setRole.mockResolvedValue('NOT_FOUND');

    await expect(userService.setUserRole(1, 'u-2', 'MOD')).rejects.toThrow(
      new NotFoundError('USER_NOT_FOUND', 'User not found'),
    );
  });

  it('answers ConflictError for the last admin', async () => {
    users.setRole.mockResolvedValue('LAST_ADMIN');

    await expect(userService.setUserRole(1, 'u-1', 'USER')).rejects.toThrow(
      new ConflictError(
        'LAST_ADMIN',
        "The only admin can't be given another role; make someone else an admin first",
      ),
    );
  });

  it('forbids anyone but an admin before changing anything', async () => {
    users.findById.mockResolvedValue({ role: 'MOD' } as never);

    await expect(userService.setUserRole(1, 'u-1', 'ADMIN')).rejects.toThrow(
      new ForbiddenError('ROLES_ADMIN_ONLY', 'Only admins can manage global roles'),
    );
    expect(users.setRole).not.toHaveBeenCalled();
  });
});
