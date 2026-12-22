import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import { env } from '../../config/env';
import { UnprocessableError } from '../../errors';
import { assertNotBreached, isBreached } from '../../utils/pwnedPasswords';

const PASSWORD = 'Correct-Horse-7';
const SHA1 = crypto.createHash('sha1').update(PASSWORD).digest('hex').toUpperCase();
const PREFIX = SHA1.slice(0, 5);
const SUFFIX = SHA1.slice(5);

/** Another suffix, as the range lists others with the same prefix. */
const OTHER = 'F'.repeat(35);

const fetchMock = vi.fn<typeof fetch>();
const answer = (body: string, status = 200) =>
  fetchMock.mockResolvedValue(new Response(body, { status }));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('isBreached', () => {
  it('sends only the first 5 characters of the SHA-1, and asks for padding', async () => {
    answer(`${OTHER}:3\r\n`);

    await isBreached(PASSWORD);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `https://api.pwnedpasswords.com/range/${PREFIX}`,
      expect.objectContaining({ headers: { 'Add-Padding': 'true' } }),
    );
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain(SUFFIX);
  });

  it('is true when the range lists the suffix with a count', async () => {
    answer(`${OTHER}:3\r\n${SUFFIX}:42\r\n`);

    expect(await isBreached(PASSWORD)).toBe(true);
  });

  it('is false when the range doesn’t list the suffix', async () => {
    answer(`${OTHER}:3\r\n`);

    expect(await isBreached(PASSWORD)).toBe(false);
  });

  it('ignores a padding entry, whose count is 0', async () => {
    answer(`${SUFFIX}:0\r\n`);

    expect(await isBreached(PASSWORD)).toBe(false);
  });

  it.each([
    ['an error status', () => answer('', 503)],
    ['a network error', () => fetchMock.mockRejectedValue(new TypeError('fetch failed'))],
    [
      'a timeout',
      () =>
        fetchMock.mockRejectedValue(new DOMException('The operation timed out', 'TimeoutError')),
    ],
  ])('fails open on %s, with a warning', async (_label, fail) => {
    fail();

    expect(await isBreached(PASSWORD)).toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe('assertNotBreached', () => {
  const enabled = env.passwordBreachCheck;
  afterEach(() => {
    env.passwordBreachCheck = enabled;
  });

  it('refuses a breached password while the check is on', async () => {
    env.passwordBreachCheck = true;
    answer(`${SUFFIX}:42\r\n`);

    await expect(assertNotBreached(PASSWORD)).rejects.toThrow(
      new UnprocessableError(
        'PASSWORD_BREACHED',
        'This password has appeared in a data breach, please choose another one',
      ),
    );
  });

  it('asks nobody while the check is off, as in tests', async () => {
    env.passwordBreachCheck = false;

    await expect(assertNotBreached(PASSWORD)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
