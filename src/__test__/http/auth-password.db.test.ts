import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../app';
import { sendMail } from '../../config/mailer';
import type { User } from '../../generated/prisma/client';
import { prisma, seedRefreshToken, seedUser, snapshotDb } from '../helpers/test-db';
import { bearer, hashRefreshToken, refreshCookieOf } from '../helpers/tokens';

vi.mock('../../config/mailer', () => ({ sendMail: vi.fn() }));

const mail = vi.mocked(sendMail);

const OLD = 'Correct-Horse-7';
const NEW = 'Battery-Staple-9';

// A low cost keeps the tests fast; bcrypt.compare reads the cost from the hash.
const oldHash = bcrypt.hashSync(OLD, 4);

let alice: User;
let bob: User;

beforeEach(async () => {
  mail.mockReset();
  alice = await seedUser({ username: 'alice', email: 'a.smith@example.com', password: oldHash });
  bob = await seedUser({ username: 'bob' });
});

const login = (password: string) =>
  request(app).post('/auth/login').send({ username: 'alice', password });

/** Logs alice in, as a device would, and returns its refresh cookie. */
const device = async () => {
  const res = await login(OLD);
  expect(res.status).toBe(200);
  return refreshCookieOf(res);
};

const refresh = (cookie: string) => request(app).post('/auth/refresh').set('Cookie', cookie);

const changePassword = (body: object, cookie?: string) => {
  const req = request(app).put('/auth/password').set('Authorization', bearer(alice.id));
  return (cookie ? req.set('Cookie', cookie) : req).send(body);
};

/** The login (token family) of a refresh cookie. */
const familyOf = async (cookie: string) =>
  (
    await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(cookie.slice('refreshToken='.length)) },
    })
  ).familyId;

/** The logins a user still has, sorted. */
const familiesOf = async (user: User) =>
  [
    ...new Set(
      (await prisma.refreshToken.findMany({ where: { userId: user.id } })).map((t) => t.familyId),
    ),
  ].sort();

describe('PUT /auth/password', () => {
  it('changes the password and signs out every other device, but not the caller', async () => {
    const phone = await device();
    const laptop = await device();
    await seedRefreshToken(bob);
    const bobsBefore = await familiesOf(bob);

    const res = await changePassword({ currentPassword: OLD, newPassword: NEW }, laptop);

    expect(res.status).toBe(204);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await familiesOf(alice)).toEqual([await familyOf(laptop)]);
    expect(await familiesOf(bob)).toEqual(bobsBefore);
    expect((await refresh(phone)).status).toBe(401);
    expect((await refresh(laptop)).status).toBe(200);
    expect((await login(OLD)).status).toBe(401);
    expect((await login(NEW)).status).toBe(200);
    expect(mail).toHaveBeenCalledOnce();
    expect(mail.mock.calls[0][0]).toMatchObject({
      to: 'a.smith@example.com',
      subject: 'Your Memotag password was changed',
    });
  });

  it('still answers 204 with the new password stored when the email cannot be sent', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    mail.mockRejectedValueOnce(new Error('550 Mailbox unavailable'));

    try {
      const res = await changePassword({ currentPassword: OLD, newPassword: NEW });

      expect(res.status).toBe(204);
      expect(error).toHaveBeenCalled();
      expect((await login(NEW)).status).toBe(200);
    } finally {
      error.mockRestore();
    }
  });

  it('keeps every device signed in when asked to', async () => {
    const phone = await device();
    const laptop = await device();

    const res = await changePassword(
      { currentPassword: OLD, newPassword: NEW, signOutOtherDevices: false },
      laptop,
    );

    expect(res.status).toBe(204);
    expect((await refresh(phone)).status).toBe(200);
    expect((await refresh(laptop)).status).toBe(200);
    expect((await login(NEW)).status).toBe(200);
  });

  it('signs out every device without a refresh cookie', async () => {
    const phone = await device();

    const res = await changePassword({ currentPassword: OLD, newPassword: NEW });

    expect(res.status).toBe(204);
    expect(await familiesOf(alice)).toEqual([]);
    expect((await refresh(phone)).status).toBe(401);
  });

  it('treats a cookie that cookie-parser reads as JSON like no cookie', async () => {
    const phone = await device();

    const res = await changePassword(
      { currentPassword: OLD, newPassword: NEW },
      'refreshToken=j:{}',
    );

    expect(res.status).toBe(204);
    expect((await refresh(phone)).status).toBe(401);
  });

  it('rejects a wrong current password with 403 and changes nothing', async () => {
    await device();
    const before = await snapshotDb();

    const res = await changePassword({ currentPassword: 'Wrong-Horse-7', newPassword: NEW });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ code: 'INCORRECT_PASSWORD', message: 'Incorrect password' });
    expect(await snapshotDb()).toEqual(before);
  });

  it.each([
    // Left out of the JSON body.
    [
      'without a current password',
      { currentPassword: undefined, newPassword: NEW },
      'body.currentPassword',
    ],
    ['with a new password of 11 characters', { newPassword: 'Short-Pw-1!' }, 'body.newPassword'],
    ['with a new password without a digit', { newPassword: 'Battery-Staple' }, 'body.newPassword'],
    ['with the username in the new one', { newPassword: 'Alice-Staple-9' }, 'body.newPassword'],
    ['with the email’s local part in it', { newPassword: 'A.Smith-Staple-9' }, 'body.newPassword'],
    [
      'with a sign-out choice that is not true or false',
      { newPassword: NEW, signOutOtherDevices: 'yes' },
      'body.signOutOtherDevices',
    ],
  ])('returns 422 %s and changes nothing', async (_label, body, field) => {
    const before = await snapshotDb();

    const res = await changePassword({ currentPassword: OLD, ...body });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(res.body.details)).toEqual([field]);
    expect(await snapshotDb()).toEqual(before);
  });

  it('returns 422 PASSWORD_TOO_COMMON for a common password with digits and symbols added', async () => {
    const res = await changePassword({ currentPassword: OLD, newPassword: 'Password-2024!' });

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      code: 'PASSWORD_TOO_COMMON',
      message: 'This password is too common, please choose another one',
    });
    expect((await login(OLD)).status).toBe(200);
  });

  it('returns 401 without an access token', async () => {
    const res = await request(app)
      .put('/auth/password')
      .send({ currentPassword: OLD, newPassword: NEW });

    expect(res.status).toBe(401);
  });
});
