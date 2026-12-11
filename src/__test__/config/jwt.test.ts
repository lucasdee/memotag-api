import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { signToken, verifiedUserId } from '../../config/jwt';
import { unsignedTokenFor } from '../helpers/tokens';

const SECRET = 'jwt-test-secret';

describe('signToken and verifiedUserId', () => {
  it('signs a token that verifies to its user id with the same secret', () => {
    expect(verifiedUserId(signToken(42, SECRET, '5m'), SECRET)).toBe(42);
  });

  it('gives every token its own jti, even within the same second', () => {
    const decode = (token: string) => jwt.decode(token) as jwt.JwtPayload;

    expect(decode(signToken(1, SECRET, '5m')).jti).not.toBe(decode(signToken(1, SECRET, '5m')).jti);
  });

  it.each([
    ['signed with another secret', () => signToken(1, 'another-secret', '5m')],
    ['expired', () => jwt.sign({ sub: '1' }, SECRET, { expiresIn: -10 })],
    ['signed with another algorithm', () => jwt.sign({ sub: '1' }, SECRET, { algorithm: 'HS512' })],
    ['unsigned (alg: none)', () => unsignedTokenFor('1')],
    ['with a string payload', () => jwt.sign('1', SECRET)],
    ['with a sub that is no user id', () => jwt.sign({ sub: 'admin' }, SECRET)],
    ['not a token at all', () => 'not-a-token'],
  ])('refuses a token %s', (_label, makeToken) => {
    expect(verifiedUserId(makeToken(), SECRET)).toBeNull();
  });
});
