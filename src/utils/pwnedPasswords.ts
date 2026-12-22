import crypto from 'crypto';
import { env } from '../config/env';
import { UnprocessableError } from '../errors';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';

/** How long a register or a password change waits for the answer before it goes on without. */
const TIMEOUT_MS = 2000;

/**
 * Whether the password appears in Have I Been Pwned's Pwned Passwords. Only the first 5 hex
 * characters of its SHA-1 leave the server (k-anonymity); the answer lists every suffix with that
 * prefix, padded with made-up ones (count 0) so its size doesn't hint at which was asked.
 *
 * Fails open: if the service can't be reached, answers an error or is slow, this logs a warning
 * and answers false. A password change or a registration must not depend on a third party, and
 * the other rules (`assertPasswordPolicy`) still apply.
 */
export const isBreached = async (password: string): Promise<boolean> => {
  const hash = crypto.createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const suffix = hash.slice(5);
  try {
    const res = await fetch(RANGE_URL + hash.slice(0, 5), {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.text()).split('\n').some((line) => {
      const [lineSuffix, count] = line.trim().split(':');
      return lineSuffix === suffix && Number(count) > 0;
    });
  } catch (err) {
    console.warn(
      'Could not check a password against Pwned Passwords, allowing it:',
      err instanceof Error ? err.message : err,
    );
    return false;
  }
};

/**
 * Refuses a new password that appears in a known breach (422 `PASSWORD_BREACHED`), unless
 * `PASSWORD_BREACH_CHECK` is off, as it is in tests.
 */
export const assertNotBreached = async (password: string): Promise<void> => {
  if (env.passwordBreachCheck && (await isBreached(password))) {
    throw new UnprocessableError(
      'PASSWORD_BREACHED',
      'This password has appeared in a data breach, please choose another one',
    );
  }
};
