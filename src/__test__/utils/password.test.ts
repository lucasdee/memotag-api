import { describe, it, expect } from 'vitest';
import { ValidateError } from '@tsoa/runtime';
import {
  assertPasswordFitsBcrypt,
  assertPasswordPolicy,
  MAX_PASSWORD_BYTES,
} from '../../utils/password';
import { UnprocessableError } from '../../errors';
import { validationFieldsOf } from '../helpers/errors';

describe('assertPasswordFitsBcrypt', () => {
  it.each([
    ['72 ASCII characters', 'a'.repeat(72)],
    ['36 two-byte characters (72 bytes)', 'ł'.repeat(36)],
    ['18 four-byte emoji (72 bytes)', '🔑'.repeat(18)],
  ])('accepts %s', (_label, password) => {
    expect(() => assertPasswordFitsBcrypt(password)).not.toThrow();
  });

  it.each([
    ['73 ASCII characters', 'a'.repeat(73)],
    ['37 two-byte characters (74 bytes)', 'ł'.repeat(37)],
    ['19 four-byte emoji (76 bytes)', '🔑'.repeat(19)],
    ['71 ASCII characters and one two-byte character (73 bytes)', `${'a'.repeat(71)}ł`],
  ])('rejects %s', (_label, password) => {
    expect(() => assertPasswordFitsBcrypt(password)).toThrow(ValidateError);
  });

  it('reports the error on body.password without echoing the password', () => {
    const fields = validationFieldsOf(() => assertPasswordFitsBcrypt('ł'.repeat(37)));
    expect(Object.keys(fields)).toEqual(['body.password']);
    expect(fields['body.password'].value).toBeUndefined();
    expect(fields['body.password'].message).toContain(`${MAX_PASSWORD_BYTES} bytes`);
  });

  it('reports the error on the field it is given', () => {
    const fields = validationFieldsOf(() =>
      assertPasswordFitsBcrypt('ł'.repeat(37), 'newPassword'),
    );
    expect(Object.keys(fields)).toEqual(['body.newPassword']);
  });
});

describe('assertPasswordPolicy', () => {
  const alice = { username: 'alice', email: 'a.smith@example.com' };
  const check =
    (password: string, names = alice) =>
    () =>
      assertPasswordPolicy(password, names);

  const KINDS =
    'Please provide a password with a lowercase letter, an uppercase letter, a digit and a symbol';
  const NAMES =
    "Please provide a password that doesn't contain your username or the first part of your email address";

  it.each([
    ['one of each kind', 'Correct-Horse-7'],
    ['Polish letters as the lowercase and uppercase ones', 'ŁÓDŹ-zażółć-9'],
    ['a space as the symbol', 'Correct Horse 7'],
    ['an emoji as the symbol', 'CorrectHorse7🔑'],
    ['several common words together', 'Monkey-Dragon-2024'],
    ['a common word of 3 letters with digits added', 'Abc!123456789'],
  ])('accepts a password with %s', (_label, password) => {
    expect(check(password)).not.toThrow();
  });

  it.each([
    ['no lowercase letter', 'CORRECT-HORSE-7'],
    ['no uppercase letter', 'correct-horse-7'],
    ['no digit', 'Correct-Horse-Seven'],
    ['no symbol', 'CorrectHorse7'],
    ['a non-Latin digit only', 'Correct-Horse-٧'],
  ])('rejects a password with %s, on the field', (_label, password) => {
    expect(validationFieldsOf(check(password))).toEqual({ 'body.password': { message: KINDS } });
  });

  it.each([
    ['the username', 'Hi-alice-2024'],
    ['the username in other cases', 'Hi-ALICE-2024'],
    ['the local part of the email address', 'A.Smith-2024!'],
  ])('rejects a password that contains %s', (_label, password) => {
    expect(validationFieldsOf(check(password))).toEqual({ 'body.password': { message: NAMES } });
  });

  it('compares the username in Unicode NFC', () => {
    // The stored username is NFC; the password spells its accent as a combining character.
    const names = { username: 'Ren\u00e9', email: 'x@example.com' };
    expect(validationFieldsOf(check('Hi-Rene\u0301-2024', names))).toEqual({
      'body.password': { message: NAMES },
    });
  });

  it('ignores an email local part shorter than 3 characters', () => {
    expect(check('Correct-Horse-7', { username: 'alice', email: 'co@example.com' })).not.toThrow();
  });

  it.each([
    ['digits and a symbol after it', 'Password123!'],
    ['other cases and symbols between its letters', 'PaSS-word-2024'],
    ['a name', 'Michael-1985!'],
  ])('rejects a common password with %s as too common', (_label, password) => {
    expect(check(password)).toThrow(
      new UnprocessableError(
        'PASSWORD_TOO_COMMON',
        'This password is too common, please choose another one',
      ),
    );
  });

  it('reports the other rules on the field it is given', () => {
    const fields = validationFieldsOf(() =>
      assertPasswordPolicy('correct-horse-7', alice, 'newPassword'),
    );
    expect(Object.keys(fields)).toEqual(['body.newPassword']);
  });
});
