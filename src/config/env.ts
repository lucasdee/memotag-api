import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

/*
 * Every setting is read and checked once, when this module is imported, so that a
 * missing or malformed value stops startup with a message naming it. An empty value
 * counts as unset.
 */

const read = (name: string): string | undefined => {
  const raw = process.env[name];
  return raw === undefined || raw === '' ? undefined : raw;
};

const required = (name: string): string => {
  const raw = read(name);
  if (raw === undefined) {
    throw new Error(`${name} is not defined in environment variables`);
  }
  return raw;
};

/** Digits only: rejects what parseInt would quietly accept, like "5abc", " 5" or "1e3". */
const parsePositiveInt = (name: string, raw: string): number => {
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
};

const requiredPositiveInt = (name: string): number => parsePositiveInt(name, required(name));

/** Reads an optional positive integer. Unset means `fallback`. */
const optionalPositiveInt = (name: string, fallback: number): number => {
  const raw = read(name);
  return raw === undefined ? fallback : parsePositiveInt(name, raw);
};

const requiredPort = (name: string): number => {
  const raw = required(name);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a port number (1-65535), got "${raw}"`);
  }
  return value;
};

/** Reads an optional `true`/`false`. Unset means `fallback`. */
const optionalBoolean = (name: string, fallback: boolean): boolean => {
  const raw = read(name);
  if (raw === undefined) return fallback;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`${name} must be "true" or "false", got "${raw}"`);
};

/**
 * Express's `trust proxy` setting: a number of proxy hops (e.g. `1`), `true`/`false`,
 * or a comma-separated list of trusted addresses or subnets. Unset means no proxy is
 * trusted, and the client IP is the address of the connection.
 */
const parseTrustProxy = (raw: string | undefined): boolean | number | string => {
  if (raw === undefined || raw === 'false') return false;
  if (raw === 'true') return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
};

const nodeEnv = read('NODE_ENV') ?? 'development';

/**
 * bcrypt's cost for stored passwords. Each step doubles the work of a hash, for an attacker
 * and for every login alike. Low costs are for test runs only (the end-to-end suite
 * registers hundreds of users), so production refuses anything below 10. The top is 14,
 * not bcrypt's 31: a typo such as 21 for 12 would make every login take minutes.
 */
const readBcryptCost = (): number => {
  const cost = optionalPositiveInt('BCRYPT_COST', 12);
  const min = nodeEnv === 'production' ? 10 : 4;
  if (cost < min || cost > 14) {
    throw new Error(
      `BCRYPT_COST must be between ${min} and 14 (NODE_ENV=${nodeEnv}), got "${cost}"`,
    );
  }
  return cost;
};

/** The SMTP mailbox the API sends its emails from, such as the codes that confirm addresses. */
type EmailSettings = { host: string; port: number; user: string; pass: string };

const EMAIL_SETTINGS = [
  'EMAIL_SUPPORT_SMTP_HOST',
  'EMAIL_SUPPORT_SMTP_PORT',
  'EMAIL_SUPPORT_USER',
  'EMAIL_SUPPORT_PASS',
] as const;

/**
 * All four EMAIL_SUPPORT_* settings, or none. Production needs them, or nobody could confirm an
 * address; elsewhere, unset means emails are printed to the console instead (config/mailer.ts).
 */
const readEmailSettings = (): EmailSettings | null => {
  const missing = EMAIL_SETTINGS.filter((name) => read(name) === undefined);
  if (missing.length === EMAIL_SETTINGS.length && nodeEnv !== 'production') return null;
  if (missing.length > 0) {
    throw new Error(
      `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not defined in environment ` +
        `variables: set all of ${EMAIL_SETTINGS.join(', ')}` +
        (nodeEnv === 'production' ? ' (required when NODE_ENV=production)' : ', or none'),
    );
  }
  return {
    host: required('EMAIL_SUPPORT_SMTP_HOST'),
    port: requiredPort('EMAIL_SUPPORT_SMTP_PORT'),
    user: required('EMAIL_SUPPORT_USER'),
    pass: required('EMAIL_SUPPORT_PASS'),
  };
};

export const env = {
  nodeEnv,
  port: requiredPort('PORT'),
  corsOrigin: required('CORS_ORIGIN'),
  jwt: {
    secret: required('JWT_SECRET'),
    refreshSecret: required('JWT_REFRESH_SECRET'),
    refreshHashSecret: required('JWT_REFRESH_HASH_SECRET'),
    accessTokenExpiresInMinutes: requiredPositiveInt('JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES'),
    refreshTokenExpiresInDays: requiredPositiveInt('JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS'),
  },
  db: {
    user: required('DATABASE_USER'),
    password: required('DATABASE_PASSWORD'),
    host: required('DATABASE_HOST'),
    port: requiredPort('DATABASE_PORT'),
    name: required('DATABASE_NAME'),
    // Not used by the app itself, and optional, so deployments that only run the server or
    // `prisma migrate deploy` don't need it: prisma.config.ts builds the shadow database URL
    // for `prisma migrate dev` from it. Unset, `prisma migrate dev` creates a temporary
    // shadow database itself, which needs a user allowed to create databases.
    shadowName: read('SHADOW_DATABASE_NAME'),
  },
  trustProxy: parseTrustProxy(read('TRUST_PROXY')),
  bcryptCost: readBcryptCost(),
  // Ask Have I Been Pwned whether a new password appeared in a breach (utils/pwnedPasswords).
  // Off in tests, so they never call an outside service.
  passwordBreachCheck: optionalBoolean('PASSWORD_BREACH_CHECK', nodeEnv !== 'test'),
  email: readEmailSettings(),
  // Access log file, rotated daily (see app.ts). A relative directory is resolved
  // against the working directory. Off in tests, so test requests don't end up in it.
  accessLog: {
    enabled: optionalBoolean('ACCESS_LOG_ENABLED', nodeEnv !== 'test'),
    dir: path.resolve(read('ACCESS_LOG_DIR') ?? 'logs'),
  },
  // Serve Swagger UI at /docs. Off in production unless turned on explicitly.
  docsEnabled: optionalBoolean('DOCS_ENABLED', nodeEnv !== 'production'),
  // Requests per client IP to the auth endpoints, per window (see middlewares/rateLimit).
  rateLimit: {
    enabled: optionalBoolean('RATE_LIMIT_ENABLED', true),
    loginMax: optionalPositiveInt('RATE_LIMIT_LOGIN_MAX', 10),
    registerMax: optionalPositiveInt('RATE_LIMIT_REGISTER_MAX', 5),
    refreshMax: optionalPositiveInt('RATE_LIMIT_REFRESH_MAX', 60),
  },
};
