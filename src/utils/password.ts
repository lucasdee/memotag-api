import { bodyValidationError } from './bodyValidationError';
import { COMMON_PASSWORDS } from './commonPasswords';
import { UnprocessableError } from '../errors';

/** bcrypt only uses the first 72 bytes of a password and silently ignores the rest. */
export const MAX_PASSWORD_BYTES = 72;

/**
 * Rejects passwords longer than bcrypt can use. The DTO's `@maxLength 72` counts
 * characters, but accented letters take 2 bytes in UTF-8 and emoji take 4, so a
 * password within that limit can still exceed 72 bytes.
 *
 * Throws the same 422 ValidateError that tsoa raises for invalid request bodies, on `field`.
 */
export const assertPasswordFitsBcrypt = (password: string, field = 'password'): void => {
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw bodyValidationError(
      field,
      `Please provide a shorter password. It can be at most ${MAX_PASSWORD_BYTES} bytes, ` +
        'and characters such as accented letters or emoji take more than one byte',
    );
  }
};

/**
 * The kinds of characters a new password must have. Letters are any script's, so `ą` and `Ł`
 * count; a symbol is anything that is neither a letter nor a digit, spaces and emoji included.
 */
const REQUIRED_KINDS = [/\p{Ll}/u, /\p{Lu}/u, /[0-9]/, /[^\p{L}\p{Nd}]/u];

/** Shorter names would forbid too much: an email address `ab@…` would forbid every "ab". */
const MIN_NAME_LENGTH = 3;

/** Shorter words would refuse random passwords whose few letters happen to spell one. */
const MIN_COMMON_WORD_LENGTH = 4;

/**
 * The rules for a new password, at registration and when it is changed, beyond its length (the
 * DTO's `@minLength 12`) and `assertPasswordFitsBcrypt`. Login doesn't apply them, so passwords
 * set before them keep working. memotag-pwa checks the first two the same way, with the same
 * messages, and maps the last one's code onto the field.
 *
 * - a lowercase and an uppercase letter, a digit and a symbol (422 on `field`),
 * - not containing the username or the email address's local part, ignoring case (422 on `field`),
 * - not a common password with digits and symbols added, such as `Password123!`: its letters
 *   alone aren't one of `COMMON_PASSWORDS` (422 `PASSWORD_TOO_COMMON`).
 *
 * `username` and `email` are as stored: the username in NFC, the email in NFC and lowercased.
 */
export const assertPasswordPolicy = (
  password: string,
  { username, email }: { username: string; email: string },
  field = 'password',
): void => {
  if (!REQUIRED_KINDS.every((kind) => kind.test(password))) {
    throw bodyValidationError(
      field,
      'Please provide a password with a lowercase letter, an uppercase letter, a digit and a symbol',
    );
  }

  const lowered = password.normalize('NFC').toLowerCase();
  const names = [username.toLowerCase(), email.slice(0, email.lastIndexOf('@'))];
  if (names.some((name) => name.length >= MIN_NAME_LENGTH && lowered.includes(name))) {
    throw bodyValidationError(
      field,
      "Please provide a password that doesn't contain your username or the first part of your email address",
    );
  }

  const letters = lowered.replace(/\P{L}/gu, '');
  if (letters.length >= MIN_COMMON_WORD_LENGTH && COMMON_PASSWORDS.has(letters)) {
    throw new UnprocessableError(
      'PASSWORD_TOO_COMMON',
      'This password is too common, please choose another one',
    );
  }
};
