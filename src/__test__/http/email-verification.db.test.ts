import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../app';
import { sendMail } from '../../config/mailer';
import type { User } from '../../generated/prisma/client';
import { userRepository } from '../../repositories/user.repository';
import { prisma, seedUser } from '../helpers/test-db';
import { bearer, refreshCookieOf } from '../helpers/tokens';

vi.mock('../../config/mailer', () => ({ sendMail: vi.fn() }));

const mail = vi.mocked(sendMail);

const ALICE = { username: 'alice', password: 'Correct-Horse-7' };

let admin: User;

const requireConfirmation = (required: boolean) =>
  request(app)
    .patch('/settings')
    .set('Authorization', bearer(admin.id))
    .send({ emailVerificationRequired: required });

const register = (overrides: object = {}) =>
  request(app)
    .post('/auth/register')
    .send({ ...ALICE, email: 'alice@example.com', ...overrides });

const login = () => request(app).post('/auth/login').send(ALICE);

const verify = (code: string) =>
  request(app)
    .post('/auth/verify-email')
    .send({ ...ALICE, code });

const resend = () => request(app).post('/auth/verify-email/resend').send(ALICE);

/** The code in the email sent last. */
const lastCode = () => /\b\d{8}\b/.exec(mail.mock.calls.at(-1)![0].subject)![0];

/** A code that isn't `code`. */
const otherThan = (code: string) => (code === '00000000' ? '11111111' : '00000000');

const alice = () => prisma.user.findUniqueOrThrow({ where: { username: 'alice' } });

beforeEach(async () => {
  mail.mockReset();
  admin = await seedUser({ username: 'admin', role: 'ADMIN' });
  expect((await requireConfirmation(true)).body).toEqual({
    registrationEnabled: true,
    emailVerificationRequired: true,
  });
});

describe('email confirmation', () => {
  it('register → login refused → wrong code → right code logs in', async () => {
    const registered = await register({ language: 'pl' });
    expect(registered.status).toBe(201);
    expect(mail).toHaveBeenCalledOnce();
    expect(mail.mock.calls[0][0]).toMatchObject({
      to: 'alice@example.com',
      subject: expect.stringMatching(/^Twój kod do Memotag: \d{8}$/),
    });
    const code = lastCode();

    // Others can't pick the account until it is confirmed.
    const search = () => request(app).get('/users').set('Authorization', bearer(admin.id));
    expect((await search()).body).toEqual([]);

    const refused = await login();
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please confirm your email address with the code sent to it',
    });
    expect(refused.headers['set-cookie']).toBeUndefined();

    const wrong = await verify(otherThan(code));
    expect(wrong.status).toBe(403);
    expect(wrong.body).toEqual({
      code: 'VERIFICATION_CODE_INVALID',
      message: 'The code is incorrect',
    });

    const verified = await verify(code);
    expect(verified.status).toBe(200);
    expect(verified.body.accessToken).toEqual(expect.any(String));
    expect(refreshCookieOf(verified)).toMatch(/^refreshToken=./);
    expect(await alice()).toMatchObject({ emailVerifiedAt: expect.any(Date), emailCodeHash: null });

    expect((await login()).status).toBe(200);
    expect((await search()).body).toEqual([expect.objectContaining({ username: 'alice' })]);
  });

  it('allows five wrong codes; a new code then replaces the old one', async () => {
    await register();
    const first = lastCode();

    for (let i = 0; i < 5; i++) expect((await verify(otherThan(first))).status).toBe(403);
    const used = await verify(first);
    expect(used.status).toBe(403);
    expect(used.body.code).toBe('VERIFICATION_CODE_EXPIRED');

    // Right after the first email, a new code isn't sent yet.
    expect((await resend()).status).toBe(204);
    expect(mail).toHaveBeenCalledOnce();

    // A minute later it is: the current code then expires in 14 minutes or less.
    await prisma.user.update({
      where: { username: 'alice' },
      data: { emailCodeExpiresAt: new Date(Date.now() + 13 * 60 * 1000) },
    });
    expect((await resend()).status).toBe(204);
    expect(mail).toHaveBeenCalledTimes(2);
    const second = lastCode();

    if (second !== first) expect((await verify(first)).body.code).toBe('VERIFICATION_CODE_INVALID');
    expect((await verify(second)).status).toBe(200);
  });

  it('checks the password before the code, and a resend before sending', async () => {
    await register();
    const code = lastCode();

    const wrongPassword = await request(app)
      .post('/auth/verify-email')
      .send({ ...ALICE, password: 'wrong', code });
    expect(wrongPassword.status).toBe(401);
    expect((await alice()).emailCodeAttempts).toBe(0);

    const resent = await request(app)
      .post('/auth/verify-email/resend')
      .send({ ...ALICE, password: 'wrong' });
    expect(resent.status).toBe(401);
    expect(mail).toHaveBeenCalledOnce();
  });

  it('rejects a code that is not 8 digits', async () => {
    await register();

    const res = await verify('1234');

    expect(res.status).toBe(422);
    expect(res.body.details['body.code'].message).toBe('Please provide the 8-digit code');
  });

  it('lets a registration take over an account left unconfirmed for a day', async () => {
    await register();

    // Within the day, both the username and the email stay taken for anyone else.
    const other = await register({ email: 'other@example.com', password: 'Second-Secret-9' });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('USERNAME_TAKEN');
    expect((await alice()).email).toBe('alice@example.com');
    expect((await register({ username: 'bob' })).status).toBe(409);

    await prisma.user.update({
      where: { username: 'alice' },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    const again = await register({ email: 'alice2@example.com', password: 'Second-Secret-9' });
    expect(again.status).toBe(201);
    expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(1);
    expect((await alice()).email).toBe('alice2@example.com');
  });

  describe('registering again over your own unconfirmed account', () => {
    it('replaces it at once, so a mistyped email can be corrected', async () => {
      await register({ email: 'alcie@example.com' });
      const first = lastCode();

      const again = await register();

      expect(again.status).toBe(201);
      expect(mail.mock.calls.at(-1)![0].to).toBe('alice@example.com');
      expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(1);
      const second = lastCode();
      if (second !== first) {
        expect((await verify(first)).body.code).toBe('VERIFICATION_CODE_INVALID');
      }
      expect((await verify(second)).status).toBe(200);

      // The mistyped address is free again, and the account, now confirmed, can't be replaced.
      expect((await register({ username: 'bob', email: 'alcie@example.com' })).status).toBe(201);
      expect((await register({ email: 'new@example.com' })).body.code).toBe('USERNAME_TAKEN');
      expect((await alice()).email).toBe('alice@example.com');
    });

    it('keeps it when the new email is already registered', async () => {
      await register({ email: 'alcie@example.com' });
      const code = lastCode();

      const again = await register({ email: admin.email });

      expect(again.status).toBe(409);
      expect(again.body.code).toBe('DUPLICATE_VALUE');
      expect((await alice()).email).toBe('alcie@example.com');
      expect((await verify(code)).status).toBe(200);
    });

    it('keeps it for the same email, sending a new code at most once a minute', async () => {
      const { uuid } = (await register()).body as { uuid: string };

      const again = await register({ displayName: 'Alice' });
      expect(again.status).toBe(201);
      expect(again.body).toMatchObject({ uuid, displayName: 'Alice' });
      expect(mail).toHaveBeenCalledOnce();

      // A minute later, a new one is sent: the current code then expires in 14 minutes or less.
      await prisma.user.update({
        where: { username: 'alice' },
        data: { emailCodeExpiresAt: new Date(Date.now() + 13 * 60 * 1000) },
      });
      expect((await register()).body).toMatchObject({ uuid, displayName: null });
      expect(mail).toHaveBeenCalledTimes(2);
      expect((await verify(lastCode())).status).toBe(200);
    });

    it('leaves one account when sent several times at once', async () => {
      await register({ email: 'alcie@example.com' });

      const statuses = (await Promise.all([register(), register(), register()])).map(
        (res) => res.status,
      );

      expect(statuses).toContain(201);
      expect(statuses.filter((status) => status !== 201 && status !== 409)).toEqual([]);
      expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(1);
    });

    it('is refused when the account is confirmed meanwhile', async () => {
      await register({ email: 'alcie@example.com' });
      const pending = await userRepository.findCredentialsByUsername('alice');
      vi.spyOn(userRepository, 'findCredentialsByUsername').mockImplementationOnce(async () => {
        await prisma.user.update({
          where: { username: 'alice' },
          data: { emailVerifiedAt: new Date() },
        });
        return pending;
      });

      expect((await register()).status).toBe(409);
      expect((await alice()).email).toBe('alcie@example.com');
    });

    it('survives the first registration removing its account when its email fails late', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mail.mockImplementationOnce(async () => {
        expect((await register()).status).toBe(201);
        throw new Error('550 No such user');
      });

      expect((await register({ email: 'alcie@example.com' })).status).toBe(503);

      expect((await alice()).email).toBe('alice@example.com');
      expect((await verify(lastCode())).status).toBe(200);
    });
  });

  it('keeps unconfirmed accounts from being shared with, so a takeover stays possible', async () => {
    // Register answers with the uuid, so whoever registered someone else's address knows it.
    const { uuid } = (await register()).body as { uuid: string };
    const memo = await request(app)
      .post('/memos/create')
      .set('Authorization', bearer(admin.id))
      .send({ title: 'Squat', content: 'Holds the account' });

    const assigned = await request(app)
      .post('/memos/assign')
      .set('Authorization', bearer(admin.id))
      .send({ memoUuid: memo.body.uuid, userUuid: uuid });
    expect(assigned.status).toBe(404);
    expect(assigned.body).toEqual({ code: 'USER_NOT_FOUND', message: 'User not found' });

    await prisma.user.update({
      where: { username: 'alice' },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    expect((await register({ username: 'bob' })).status).toBe(201);
  });

  it('never takes over a confirmed account, however old', async () => {
    await seedUser({
      username: 'alice',
      email: 'alice@example.com',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    });

    expect((await register()).status).toBe(409);
    expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(1);
  });

  it('removes the account again when the email cannot be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mail.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));

    const failed = await register();
    expect(failed.status).toBe(503);
    expect(failed.body).toEqual({
      code: 'EMAIL_SEND_FAILED',
      message: 'The email with the code could not be sent, please try again later',
    });
    expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(0);

    expect((await register()).status).toBe(201);
  });

  it('turning confirmation off lets the accounts waiting for their code log in', async () => {
    await register();
    expect((await login()).status).toBe(403);

    expect((await requireConfirmation(false)).status).toBe(200);

    expect((await login()).status).toBe(200);
  });

  it('confirms accounts registered while it is off, and those that existed before', async () => {
    await requireConfirmation(false);
    await register();
    expect(mail).not.toHaveBeenCalled();

    await requireConfirmation(true);
    await seedUser({ username: 'bob', password: await bcrypt.hash('Correct-Horse-7', 4) });

    expect((await login()).status).toBe(200);
    const bob = await request(app)
      .post('/auth/login')
      .send({ username: 'bob', password: 'Correct-Horse-7' });
    expect(bob.status).toBe(200);
  });
});
