import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app';
import type { User } from '../../generated/prisma/client';
import { seedUser, snapshotDb } from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

let alice: User;

const patchMe = (body: object, user: User = alice) =>
  request(app).patch('/users/me').set('Authorization', bearer(user.id)).send(body);

const createList = async (title: string) =>
  (
    await request(app)
      .post('/shopping-lists/create')
      .set('Authorization', bearer(alice.id))
      .send({ title })
  ).body as { currency: string };

beforeEach(async () => {
  alice = await seedUser({ username: 'alice', displayName: 'Alice' });
});

describe('PATCH /users/me', () => {
  it('starts a new account in USD, and changes its default currency', async () => {
    const before = await request(app).get('/users/me').set('Authorization', bearer(alice.id));
    expect(before.body.currency).toBe('USD');

    const res = await patchMe({ currency: 'PLN' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ username: 'alice', displayName: 'Alice', currency: 'PLN' });
    const after = await request(app).get('/users/me').set('Authorization', bearer(alice.id));
    expect(after.body.currency).toBe('PLN');
  });

  it('gives new lists the author’s default currency, leaving existing ones as they are', async () => {
    const old = await createList('In dollars');
    await patchMe({ currency: 'EUR' });

    expect(old.currency).toBe('USD');
    expect((await createList('In euros')).currency).toBe('EUR');
  });

  it('changes the display name, trimmed, and removes it when empty or null', async () => {
    expect((await patchMe({ displayName: '  Alice Smith ' })).body.displayName).toBe('Alice Smith');
    expect((await patchMe({ displayName: '   ' })).body.displayName).toBeNull();
    await patchMe({ displayName: 'Ally' });
    expect((await patchMe({ displayName: null })).body.displayName).toBeNull();
  });

  it.each([
    ['a currency the runtime doesn’t know', { currency: 'ABC' }],
    ['a currency in small letters', { currency: 'eur' }],
    ['a display name over 64 characters', { displayName: 'a'.repeat(65) }],
    ['a field it doesn’t change', { role: 'ADMIN' }],
  ])('refuses %s with 422, changing nothing', async (_label, body) => {
    const before = await snapshotDb();

    const res = await patchMe(body);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(await snapshotDb()).toEqual(before);
  });

  it('keeps everything for a change that changes nothing', async () => {
    await patchMe({ currency: 'PLN' });

    for (const body of [{}, { currency: 'PLN' }]) {
      const res = await patchMe(body);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ displayName: 'Alice', currency: 'PLN' });
    }
  });

  it('answers 401 without a token', async () => {
    expect((await request(app).patch('/users/me').send({ currency: 'EUR' })).status).toBe(401);
  });
});
