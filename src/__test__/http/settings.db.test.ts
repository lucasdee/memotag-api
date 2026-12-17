import { describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../app';
import { bearer } from '../helpers/tokens';
import { prisma, seedUser, snapshotDb } from '../helpers/test-db';

const register = (username: string) =>
  request(app)
    .post('/auth/register')
    .send({ username, password: 'secret123', email: `${username}@example.com` });

describe('registration switch', () => {
  it('an admin turns registration off and on again', async () => {
    const admin = await seedUser({
      username: 'admin',
      role: 'ADMIN',
      password: await bcrypt.hash('secret123', 4),
    });

    expect((await request(app).get('/settings')).body).toEqual({
      registrationEnabled: true,
      currency: 'PLN',
    });

    const off = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ registrationEnabled: false });
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ registrationEnabled: false, currency: 'PLN' });
    expect((await request(app).get('/settings')).body).toEqual({
      registrationEnabled: false,
      currency: 'PLN',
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
      .send({ username: 'admin', password: 'secret123' });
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
  it('is PLN until an admin sets another ISO 4217 currency', async () => {
    const admin = await seedUser({ role: 'ADMIN' });
    expect((await request(app).get('/settings')).body.currency).toBe('PLN');

    const res = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ currency: 'EUR' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ registrationEnabled: true, currency: 'EUR' });
    expect((await request(app).get('/settings')).body.currency).toBe('EUR');
  });

  it.each(['eur', 'ABC', 'EURO'])('refuses %s, changing nothing', async (currency) => {
    const admin = await seedUser({ role: 'ADMIN' });
    const before = await snapshotDb();

    const res = await request(app)
      .patch('/settings')
      .set('Authorization', bearer(admin.id))
      .send({ currency });

    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({
      'body.currency': expect.objectContaining({
        message: 'Please provide a currency as a three-letter ISO 4217 code, such as PLN',
      }),
    });
    expect(await snapshotDb()).toEqual(before);
  });
});
