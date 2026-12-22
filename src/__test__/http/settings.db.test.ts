import { describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../app';
import { bearer } from '../helpers/tokens';
import { prisma, seedUser, snapshotDb } from '../helpers/test-db';

const register = (username: string) =>
  request(app)
    .post('/auth/register')
    .send({ username, password: 'Correct-Horse-7', email: `${username}@example.com` });

describe('registration switch', () => {
  it('an admin turns registration off and on again', async () => {
    const admin = await seedUser({
      username: 'admin',
      role: 'ADMIN',
      password: await bcrypt.hash('Correct-Horse-7', 4),
    });

    expect((await request(app).get('/settings')).body).toEqual({
      registrationEnabled: true,
      emailVerificationRequired: false,
    });

    const off = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ registrationEnabled: false });
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ registrationEnabled: false, emailVerificationRequired: false });
    expect((await request(app).get('/settings')).body).toEqual({
      registrationEnabled: false,
      emailVerificationRequired: false,
    });

    const refused = await register('alice');
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({
      code: 'REGISTRATION_CLOSED',
      message: 'Registration is turned off',
    });
    expect(await prisma.user.count({ where: { username: 'alice' } })).toBe(0);

    // Existing users still log in while registration is off.
    const login = await request(app)
      .post('/auth/login')
      .send({ username: 'admin', password: 'Correct-Horse-7' });
    expect(login.status).toBe(200);

    await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ registrationEnabled: true });

    expect((await register('alice')).status).toBe(201);
  });

  it.each(['USER', 'MOD'] as const)('a global %s cannot change the settings', async (role) => {
    const user = await seedUser({ role });
    const before = await snapshotDb();

    const res = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(user.id))
      .send({ registrationEnabled: false });

    expect(res.status).toBe(403);
    expect(await snapshotDb()).toEqual(before);
  });
});

describe('currency', () => {
  it('is no longer a system setting: each list and user has their own', async () => {
    const admin = await seedUser({ role: 'ADMIN' });

    const res = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ currency: 'EUR' });

    expect(res.status).toBe(422);
    expect((await request(app).get('/settings')).body).not.toHaveProperty('currency');
  });
});
