import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app';
import type { User } from '../../generated/prisma/client';
import { prisma, seedUser, snapshotDb } from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

let admin: User;

const listRoles = (query = '', caller: User = admin) =>
  request(app).get(`/users/roles${query}`).set('Authorization', bearer(caller.id));

const setRole = (target: Pick<User, 'uuid'>, role: unknown, caller: User = admin) =>
  request(app)
    .put(`/users/${target.uuid}/role`)
    .set('Authorization', bearer(caller.id))
    .send({ role });

const roleOf = async (user: Pick<User, 'id'>) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { role: true } })).role;

const ADMINS_ONLY = { code: 'ROLES_ADMIN_ONLY', message: 'Only admins can manage global roles' };

beforeEach(async () => {
  admin = await seedUser({ username: 'admin', displayName: 'The Admin', role: 'ADMIN' });
});

describe('GET /users/roles', () => {
  it('returns 401 without a token', async () => {
    expect((await request(app).get('/users/roles')).status).toBe(401);
  });

  it.each(['USER', 'MOD'] as const)('returns 403 to a global %s', async (role) => {
    const res = await listRoles('', await seedUser({ role }));

    expect(res.status).toBe(403);
    expect(res.body).toEqual(ADMINS_ONLY);
  });

  it('lists the MODs and ADMINs, the caller included, with uuid, username, display name and role', async () => {
    const mod = await seedUser({ username: 'bob', role: 'MOD' });
    await seedUser({ username: 'carol' });

    const res = await listRoles();

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { uuid: admin.uuid, username: 'admin', displayName: 'The Admin', role: 'ADMIN' },
      { uuid: mod.uuid, username: 'bob', displayName: null, role: 'MOD' },
    ]);
  });

  it('finds users of every role with search, ignoring case and accents', async () => {
    await seedUser({ username: 'Ålice', role: 'MOD' });
    await seedUser({ username: 'alicia' });
    await seedUser({ username: 'bob', displayName: 'Alison' });
    await seedUser({ username: 'carol' });

    const res = await listRoles('?search=ALI');

    expect(res.body.map((u: { username: string; role: string }) => [u.username, u.role])).toEqual([
      ['Ålice', 'MOD'],
      ['alicia', 'USER'],
      ['bob', 'USER'],
    ]);
  });

  it('pages with limit and offset', async () => {
    for (const username of ['m1', 'm2', 'm3']) await seedUser({ username, role: 'MOD' });

    const page = async (query: string) =>
      (await listRoles(query)).body.map((u: { username: string }) => u.username);

    expect(await page('?limit=2')).toEqual(['admin', 'm1']);
    expect(await page('?limit=2&offset=2')).toEqual(['m2', 'm3']);
  });

  it.each([
    ['limit=0', 'limit'],
    ['limit=51', 'limit'],
    ['offset=-1', 'offset'],
    ['search=', 'search'],
    [`search=${'a'.repeat(65)}`, 'search'],
  ])('returns 422 for %s', async (query, field) => {
    const res = await listRoles(`?${query}`);

    expect(res.status).toBe(422);
    expect(res.body.details).toHaveProperty([field]);
  });
});

describe('PUT /users/{userUuid}/role', () => {
  it('returns 401 without a token', async () => {
    const res = await request(app).put(`/users/${admin.uuid}/role`).send({ role: 'USER' });

    expect(res.status).toBe(401);
  });

  it('an admin gives a user another role, which takes effect at once', async () => {
    const bob = await seedUser({ username: 'bob' });

    const promoted = await setRole(bob, 'ADMIN');
    expect(promoted.status).toBe(200);
    expect(promoted.body).toEqual({
      uuid: bob.uuid,
      username: 'bob',
      displayName: null,
      role: 'ADMIN',
    });
    expect(await roleOf(bob)).toBe('ADMIN');

    // Bob's token is unchanged, yet he is an admin now: the role is read from the database.
    expect((await listRoles('', bob)).status).toBe(200);

    expect((await setRole(bob, 'MOD')).body.role).toBe('MOD');
    expect((await listRoles('', bob)).status).toBe(403);
  });

  it('accepts the uuid in upper case', async () => {
    const bob = await seedUser({ username: 'bob' });

    const res = await setRole({ uuid: bob.uuid.toUpperCase() }, 'MOD');

    expect(res.status).toBe(200);
    expect(await roleOf(bob)).toBe('MOD');
  });

  it('returns 404 for a user that does not exist', async () => {
    const res = await setRole({ uuid: '00000000-0000-4000-8000-000000000000' }, 'MOD');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'USER_NOT_FOUND', message: 'User not found' });
  });

  it.each(['USER', 'MOD'] as const)(
    'returns 403 to a global %s and changes nothing',
    async (role) => {
      const caller = await seedUser({ role });
      const before = await snapshotDb();

      const res = await setRole(caller, 'ADMIN', caller);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(ADMINS_ONLY);
      expect(await snapshotDb()).toEqual(before);
    },
  );

  it('refuses to give the only admin another role', async () => {
    const before = await snapshotDb();

    const res = await setRole(admin, 'MOD');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'LAST_ADMIN',
      message: "The only admin can't be given another role; make someone else an admin first",
    });
    expect(await snapshotDb()).toEqual(before);
  });

  it('lets an admin give themselves another role while another admin is left', async () => {
    await seedUser({ username: 'second', role: 'ADMIN' });

    const res = await setRole(admin, 'USER');

    expect(res.status).toBe(200);
    expect(await roleOf(admin)).toBe('USER');
  });

  it('lets the only admin be given the ADMIN role again', async () => {
    expect((await setRole(admin, 'ADMIN')).status).toBe(200);
  });

  it.each([
    ['an unknown role', { role: 'OWNER' }],
    ['no role', {}],
    ['an unknown field', { role: 'MOD', extra: true }],
  ])('returns 422 for %s', async (_label, body) => {
    const bob = await seedUser({ username: 'bob' });

    const res = await request(app)
      .put(`/users/${bob.uuid}/role`)
      .set('Authorization', bearer(admin.id))
      .send(body);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});
