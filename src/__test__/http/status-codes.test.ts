import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app';

const { prisma } = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn() },
    refreshToken: { deleteMany: vi.fn() },
    systemSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}));

// vi.mock is hoisted above the imports, so `app` is loaded with the fake client.
vi.mock('../../config/db', () => ({ prisma }));

const accessTokenFor = (userId: number) =>
  jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET!, { expiresIn: '5m' });

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /auth/register', () => {
  it('returns 409 when the username is already taken', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 1 });

    const res = await request(app).post('/auth/register').send({
      username: 'alice',
      password: 'secret123',
      email: 'alice@example.com',
    });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'USERNAME_TAKEN', message: 'Username is already taken' });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('returns 403 when registration is turned off', async () => {
    prisma.systemSettings.findUnique.mockResolvedValue({ registrationEnabled: false });

    const res = await request(app).post('/auth/register').send({
      username: 'alice',
      password: 'secret123',
      email: 'alice@example.com',
    });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      code: 'REGISTRATION_CLOSED',
      message: 'Registration is turned off',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('GET /settings', () => {
  it('returns the defaults without a token while no admin has changed them', async () => {
    prisma.systemSettings.findUnique.mockResolvedValue(null);

    const res = await request(app).get('/settings');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ registrationEnabled: true });
  });
});

describe('PATCH /settings', () => {
  const update = (userId: number, body: object) =>
    request(app)
      .patch('/settings')
      .set('Authorization', `Bearer ${accessTokenFor(userId)}`)
      .send(body);

  it.each(['USER', 'MOD'])('returns 403 for a %s', async (role) => {
    prisma.user.findUnique.mockResolvedValue({ role });

    const res = await update(1, { registrationEnabled: false });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      code: 'SETTINGS_ADMIN_ONLY',
      message: 'Only admins can change the system settings',
    });
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  it('returns 403 when the user no longer exists', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const res = await update(1, { registrationEnabled: false });

    expect(res.status).toBe(403);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).patch('/settings').send({ registrationEnabled: false });

    expect(res.status).toBe(401);
  });

  it.each([
    ['a value that is not a boolean', { registrationEnabled: 'no' }],
    ['an unknown setting', { registrationEnabled: false, other: true }],
  ])('returns 422 for %s', async (_label, body) => {
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });

    const res = await update(1, body);

    expect(res.status).toBe(422);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  it('changes the settings for an admin', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });
    prisma.systemSettings.upsert.mockResolvedValue({ registrationEnabled: false });

    const res = await update(1, { registrationEnabled: false });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ registrationEnabled: false });
  });
});

describe('POST /auth/revoke-expired-tokens', () => {
  const revoke = (userId: number) =>
    request(app)
      .post('/auth/revoke-expired-tokens')
      .set('Authorization', `Bearer ${accessTokenFor(userId)}`);

  it.each(['USER', 'MOD'])('returns 403 for a %s', async (role) => {
    prisma.user.findUnique.mockResolvedValue({ role });

    const res = await revoke(1);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      code: 'TOKENS_ADMIN_ONLY',
      message: 'Only admins can revoke expired tokens',
    });
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('returns 403 when the user no longer exists', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const res = await revoke(1);

    expect(res.status).toBe(403);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/auth/revoke-expired-tokens');

    expect(res.status).toBe(401);
  });

  it('revokes expired tokens for an admin', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 3 });

    const res = await revoke(1);

    expect(res.status).toBe(204);
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledOnce();
  });
});
