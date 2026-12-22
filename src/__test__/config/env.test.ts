import path from 'path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SMTP_ENV, stubSmtpEnv } from '../helpers/smtp';

const REQUIRED = [
  'CORS_ORIGIN',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'JWT_REFRESH_HASH_SECRET',
  'JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES',
  'JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS',
  'PORT',
  'DATABASE_USER',
  'DATABASE_PASSWORD',
  'DATABASE_HOST',
  'DATABASE_NAME',
  'DATABASE_PORT',
];

// env.ts runs its checks when imported, so each test imports a fresh copy.
const loadEnv = async () => (await import('../../config/env')).env;

beforeEach(() => {
  vi.resetModules();
  // Production requires them; the tests of other settings run in production too.
  stubSmtpEnv();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('env', () => {
  // An empty value counts as missing. It is also not overwritten by dotenv,
  // so a local .env file cannot mask the missing variable.
  it.each(REQUIRED)('throws when %s is missing', async (name) => {
    vi.stubEnv(name, '');

    await expect(loadEnv()).rejects.toThrow(`${name} is not defined in environment variables`);
  });

  it('parses numeric settings', async () => {
    vi.stubEnv('PORT', '8080');
    vi.stubEnv('DATABASE_PORT', '3307');
    vi.stubEnv('JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES', '15');
    vi.stubEnv('JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS', '30');

    const env = await loadEnv();

    expect(env.port).toBe(8080);
    expect(env.db.port).toBe(3307);
    expect(env.jwt.accessTokenExpiresInMinutes).toBe(15);
    expect(env.jwt.refreshTokenExpiresInDays).toBe(30);
  });

  describe.each(['PORT', 'DATABASE_PORT'])('%s', (name) => {
    it.each(['abc', '5abc', ' 80', '80.5', '-1', '0', '65536', '1e3'])(
      'rejects "%s"',
      async (value) => {
        vi.stubEnv(name, value);

        await expect(loadEnv()).rejects.toThrow(
          `${name} must be a port number (1-65535), got "${value}"`,
        );
      },
    );

    it.each([
      ['1', 1],
      ['65535', 65535],
    ])('accepts "%s"', async (value, expected) => {
      vi.stubEnv(name, value);

      const env = await loadEnv();

      expect(name === 'PORT' ? env.port : env.db.port).toBe(expected);
    });
  });

  it.each(['JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES', 'JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS'])(
    'rejects a %s that is not a positive integer',
    async (name) => {
      for (const value of ['abc', '5m', '0', '1.5', '-5']) {
        vi.resetModules();
        vi.stubEnv(name, value);

        await expect(loadEnv()).rejects.toThrow(
          `${name} must be a positive integer, got "${value}"`,
        );
      }
    },
  );

  // Only `prisma migrate dev` uses it, so a server or a deployment that runs
  // `prisma migrate deploy` must not need it.
  describe('SHADOW_DATABASE_NAME', () => {
    it('is optional', async () => {
      vi.stubEnv('SHADOW_DATABASE_NAME', '');

      expect((await loadEnv()).db.shadowName).toBeUndefined();
    });

    it('is read when set', async () => {
      vi.stubEnv('SHADOW_DATABASE_NAME', 'main_shadow');

      expect((await loadEnv()).db.shadowName).toBe('main_shadow');
    });
  });

  it('defaults NODE_ENV to development', async () => {
    vi.stubEnv('NODE_ENV', '');

    expect((await loadEnv()).nodeEnv).toBe('development');
  });

  describe('rate limits', () => {
    const OPTIONAL = [
      'RATE_LIMIT_ENABLED',
      'RATE_LIMIT_LOGIN_MAX',
      'RATE_LIMIT_REGISTER_MAX',
      'RATE_LIMIT_REFRESH_MAX',
    ];

    it('are enabled with default limits when not configured', async () => {
      // Empty counts as unset, and is not overwritten by a local .env file.
      OPTIONAL.forEach((name) => vi.stubEnv(name, ''));

      expect((await loadEnv()).rateLimit).toEqual({
        enabled: true,
        loginMax: 10,
        registerMax: 5,
        refreshMax: 60,
      });
    });

    it('read the configured limits', async () => {
      vi.stubEnv('RATE_LIMIT_ENABLED', 'false');
      vi.stubEnv('RATE_LIMIT_LOGIN_MAX', '20');
      vi.stubEnv('RATE_LIMIT_REGISTER_MAX', '3');
      vi.stubEnv('RATE_LIMIT_REFRESH_MAX', '100');

      expect((await loadEnv()).rateLimit).toEqual({
        enabled: false,
        loginMax: 20,
        registerMax: 3,
        refreshMax: 100,
      });
    });

    it.each(['flase', 'no', '0', 'TRUE'])('reject RATE_LIMIT_ENABLED="%s"', async (value) => {
      vi.stubEnv('RATE_LIMIT_ENABLED', value);

      await expect(loadEnv()).rejects.toThrow(
        `RATE_LIMIT_ENABLED must be "true" or "false", got "${value}"`,
      );
    });

    it.each(['0', '-5', '2.5', 'ten', '10abc'])('reject a limit of "%s"', async (value) => {
      vi.stubEnv('RATE_LIMIT_LOGIN_MAX', value);

      await expect(loadEnv()).rejects.toThrow(
        `RATE_LIMIT_LOGIN_MAX must be a positive integer, got "${value}"`,
      );
    });
  });

  describe('BCRYPT_COST', () => {
    it('defaults to 12', async () => {
      vi.stubEnv('BCRYPT_COST', '');

      expect((await loadEnv()).bcryptCost).toBe(12);
    });

    it.each([
      ['development', '4', 4],
      ['test', '14', 14],
      ['production', '10', 10],
    ])(
      'accepts it within the range (NODE_ENV=%s, BCRYPT_COST=%s)',
      async (nodeEnv, value, cost) => {
        vi.stubEnv('NODE_ENV', nodeEnv);
        vi.stubEnv('BCRYPT_COST', value);

        expect((await loadEnv()).bcryptCost).toBe(cost);
      },
    );

    // A cost meant for test runs must not weaken real passwords.
    it.each([
      ['development', '3', 4],
      ['development', '15', 4],
      ['production', '9', 10],
    ])(
      'rejects it outside the range (NODE_ENV=%s, BCRYPT_COST=%s)',
      async (nodeEnv, value, min) => {
        vi.stubEnv('NODE_ENV', nodeEnv);
        vi.stubEnv('BCRYPT_COST', value);

        await expect(loadEnv()).rejects.toThrow(
          `BCRYPT_COST must be between ${min} and 14 (NODE_ENV=${nodeEnv}), got "${value}"`,
        );
      },
    );

    it('rejects a value that is not a positive integer', async () => {
      vi.stubEnv('BCRYPT_COST', '12.5');

      await expect(loadEnv()).rejects.toThrow('BCRYPT_COST must be a positive integer, got "12.5"');
    });
  });

  it.each([
    ['', false],
    ['false', false],
    ['true', true],
    ['1', 1],
    ['2', 2],
    ['loopback, 10.0.0.0/8', 'loopback, 10.0.0.0/8'],
  ])('reads TRUST_PROXY="%s" as %s', async (value, expected) => {
    vi.stubEnv('TRUST_PROXY', value);

    expect((await loadEnv()).trustProxy).toBe(expected);
  });

  describe('access log', () => {
    it.each([
      ['development', true],
      ['production', true],
      ['test', false],
    ])('is on by default unless in tests (NODE_ENV=%s)', async (nodeEnv, expected) => {
      vi.stubEnv('NODE_ENV', nodeEnv);
      vi.stubEnv('ACCESS_LOG_ENABLED', '');

      expect((await loadEnv()).accessLog.enabled).toBe(expected);
    });

    it('can be turned on in tests and off elsewhere', async () => {
      vi.stubEnv('ACCESS_LOG_ENABLED', 'true');
      expect((await loadEnv()).accessLog.enabled).toBe(true);

      vi.resetModules();
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('ACCESS_LOG_ENABLED', 'false');
      expect((await loadEnv()).accessLog.enabled).toBe(false);
    });

    it('rejects an ACCESS_LOG_ENABLED other than true or false', async () => {
      vi.stubEnv('ACCESS_LOG_ENABLED', 'yes');

      await expect(loadEnv()).rejects.toThrow(
        'ACCESS_LOG_ENABLED must be "true" or "false", got "yes"',
      );
    });

    it('writes to "logs" in the working directory by default', async () => {
      vi.stubEnv('ACCESS_LOG_DIR', '');

      expect((await loadEnv()).accessLog.dir).toBe(path.resolve(process.cwd(), 'logs'));
    });

    it('resolves a configured directory against the working directory', async () => {
      vi.stubEnv('ACCESS_LOG_DIR', 'var/log/api');

      expect((await loadEnv()).accessLog.dir).toBe(path.resolve(process.cwd(), 'var/log/api'));
    });
  });

  describe('PASSWORD_BREACH_CHECK', () => {
    it.each([
      ['development', true],
      ['production', true],
      ['test', false],
    ])('is on by default unless in tests (NODE_ENV=%s)', async (nodeEnv, expected) => {
      vi.stubEnv('NODE_ENV', nodeEnv);
      vi.stubEnv('PASSWORD_BREACH_CHECK', '');

      expect((await loadEnv()).passwordBreachCheck).toBe(expected);
    });

    it('can be turned off', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('PASSWORD_BREACH_CHECK', 'false');

      expect((await loadEnv()).passwordBreachCheck).toBe(false);
    });
  });

  describe('EMAIL_SUPPORT_*', () => {
    const EMAIL_NAMES = Object.keys(SMTP_ENV);
    const unsetAll = () => EMAIL_NAMES.forEach((name) => vi.stubEnv(name, ''));

    it('reads all four', async () => {
      expect((await loadEnv()).email).toEqual({
        host: 'smtp.example.com',
        port: 465,
        user: 'support@example.com',
        pass: 'mail-password',
      });
    });

    it.each(['development', 'test'])('may be left out when NODE_ENV=%s', async (nodeEnv) => {
      vi.stubEnv('NODE_ENV', nodeEnv);
      unsetAll();

      expect((await loadEnv()).email).toBeNull();
    });

    it('are required in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      unsetAll();

      await expect(loadEnv()).rejects.toThrow(
        `${EMAIL_NAMES.join(', ')} are not defined in environment variables: set all of ` +
          `${EMAIL_NAMES.join(', ')} (required when NODE_ENV=production)`,
      );
    });

    it.each(EMAIL_NAMES)('refuses some without %s', async (name) => {
      vi.stubEnv(name, '');

      await expect(loadEnv()).rejects.toThrow(
        `${name} is not defined in environment variables: set all of ${EMAIL_NAMES.join(', ')}, or none`,
      );
    });

    it('rejects a port that is not one', async () => {
      vi.stubEnv('EMAIL_SUPPORT_SMTP_PORT', 'smtp');

      await expect(loadEnv()).rejects.toThrow(
        'EMAIL_SUPPORT_SMTP_PORT must be a port number (1-65535), got "smtp"',
      );
    });
  });

  describe('DOCS_ENABLED', () => {
    it.each([
      ['development', true],
      ['test', true],
      ['production', false],
    ])('defaults to on unless in production (NODE_ENV=%s)', async (nodeEnv, expected) => {
      vi.stubEnv('NODE_ENV', nodeEnv);
      vi.stubEnv('DOCS_ENABLED', '');

      expect((await loadEnv()).docsEnabled).toBe(expected);
    });

    it.each([
      ['production', 'true', true],
      ['development', 'false', false],
    ])('overrides the default (NODE_ENV=%s, DOCS_ENABLED=%s)', async (nodeEnv, value, expected) => {
      vi.stubEnv('NODE_ENV', nodeEnv);
      vi.stubEnv('DOCS_ENABLED', value);

      expect((await loadEnv()).docsEnabled).toBe(expected);
    });

    it.each(['yes', '1', 'TRUE'])('rejects "%s"', async (value) => {
      vi.stubEnv('DOCS_ENABLED', value);

      await expect(loadEnv()).rejects.toThrow(
        `DOCS_ENABLED must be "true" or "false", got "${value}"`,
      );
    });
  });

  it('exposes the configured values', async () => {
    const env = await loadEnv();

    expect(env).toMatchObject({
      nodeEnv: 'test',
      corsOrigin: 'http://localhost:3000',
      jwt: { secret: 'test-secret', refreshSecret: 'test-refresh-secret' },
      db: { host: 'localhost', name: 'test' },
    });
  });
});
