import { randomUUID } from 'crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app';
import { Prisma, type User } from '../../generated/prisma/client';
import type { Role } from '../../generated/prisma/enums';
import { userRepository } from '../../repositories/user.repository';
import {
  asDeadlockVictim,
  prisma,
  seedUser,
  setListCreatedAt,
  snapshotDb,
} from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

type List = { uuid: string; title: string; version: number; tags: string[] };

let alice: User;
let bob: User;
let carol: User;

const as = (user: User) => {
  const auth = { Authorization: bearer(user.id) };
  return {
    get: (path: string) => request(app).get(path).set(auth),
    post: (path: string, body: object) => request(app).post(path).set(auth).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set(auth).send(body),
    delete: (path: string) => request(app).delete(path).set(auth),
  };
};

const createList = async (user: User, body: object = { title: 'Weekend shopping' }) =>
  (await as(user).post('/shopping-lists/create', body)).body as List;

const assign = (by: User, list: List, to: User, role?: Role) =>
  as(by).post('/shopping-lists/assign', { listUuid: list.uuid, userUuid: to.uuid, role });

/** The titles of the lists `user` sees, newest first, with the query. */
const titles = async (user: User, query = '') =>
  ((await as(user).get(`/shopping-lists${query}`)).body as { items: { list: List }[] }).items.map(
    ({ list }) => list.title,
  );

const NO_ACCESS = {
  code: 'SHOPPING_LIST_NO_ACCESS',
  message: 'Shopping list not found or you do not have access to it',
};

beforeEach(async () => {
  alice = await seedUser({ username: 'alice', displayName: 'Alice' });
  bob = await seedUser({ username: 'bob' });
  carol = await seedUser({ username: 'carol' });
});

describe('creating and reading shopping lists', () => {
  // As with memos (memos.db.test.ts): the list and the author's assignment can deadlock.
  it('creates a list when the database rolls its first try back as a deadlock', async () => {
    const outcome = await asDeadlockVictim(
      () => as(alice).post('/shopping-lists/create', { title: 'Weekend shopping' }),
      Prisma.sql`SELECT listId FROM shopping_lists_on_users WHERE userId = ${alice.id} FOR UPDATE`,
      Prisma.sql`SELECT id FROM shopping_lists WHERE authorId = ${alice.id} FOR UPDATE`,
    );

    expect(outcome).toMatchObject({ result: { status: 201, body: { title: 'Weekend shopping' } } });
    expect(await prisma.shoppingList.count({ where: { authorId: alice.id } })).toBe(1);
    expect(await prisma.shoppingListOnUser.count({ where: { userId: alice.id } })).toBe(1);
  });

  it('creates a list whose author is its ADMIN, with tags normalized and no description', async () => {
    const res = await as(alice).post('/shopping-lists/create', {
      title: 'Weekend shopping',
      tags: ['Groceries', 'weekend', 'GROCERIES'],
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Weekend shopping',
      description: '',
      authorUuid: alice.uuid,
      authorUsername: 'alice',
      authorDisplayName: 'Alice',
      updatedByUuid: null,
      version: 1,
      tags: ['groceries', 'weekend'],
    });

    const own = await as(alice).get(`/shopping-lists/${res.body.uuid}`);
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ listUuid: res.body.uuid, role: 'ADMIN', list: res.body });
  });

  it('keeps a description, and refuses a title that is too short', async () => {
    const list = await createList(alice, { title: 'Party', description: 'For **Saturday**' });
    expect(list).toMatchObject({ description: 'For **Saturday**' });

    const short = await as(alice).post('/shopping-lists/create', { title: 'ab' });
    expect(short.status).toBe(422);
    expect(short.body.details).toHaveProperty(['body.title']);
  });

  it('answers a list you have no access to like one that does not exist', async () => {
    const list = await createList(alice);

    for (const uuid of [list.uuid, randomUUID()]) {
      const res = await as(bob).get(`/shopping-lists/${uuid}`);
      expect(res.status).toBe(403);
      expect(res.body).toEqual(NO_ACCESS);
    }
  });
});

describe('the list of shopping lists', () => {
  it('lists only yours, newest first, a page at a time', async () => {
    for (const [i, title] of ['Oldest', 'Middle', 'Newest'].entries()) {
      const list = await createList(alice, { title });
      await setListCreatedAt(list.uuid, new Date(Date.UTC(2026, 0, i + 1)));
    }
    await createList(bob, { title: 'Bob’s' });

    expect(await titles(alice)).toEqual(['Newest', 'Middle', 'Oldest']);

    const first = await as(alice).get('/shopping-lists?limit=2');
    expect(first.body.items.map((i: { list: List }) => i.list.title)).toEqual(['Newest', 'Middle']);
    const next = await as(alice).get(`/shopping-lists?limit=2&cursor=${first.body.nextCursor}`);
    expect(next.body.items.map((i: { list: List }) => i.list.title)).toEqual(['Oldest']);
    expect(next.body.nextCursor).toBeNull();

    expect((await as(alice).get('/shopping-lists?cursor=nonsense')).status).toBe(422);
  });

  it('filters by all or any of the tags, and by title ignoring case and accents', async () => {
    await createList(alice, { title: 'Crème brûlée', tags: ['dessert', 'party'] });
    await createList(alice, { title: 'Barbecue', tags: ['party'] });
    await createList(alice, { title: 'Weekly', tags: ['groceries'] });

    expect(await titles(alice, '?tags=party&tags=dessert')).toEqual(['Crème brûlée']);
    expect((await titles(alice, '?tags=dessert&tags=groceries&match=any')).sort()).toEqual([
      'Crème brûlée',
      'Weekly',
    ]);
    expect(await titles(alice, '?q=CREME')).toEqual(['Crème brûlée']);
  });

  it('counts the tags on your lists only', async () => {
    await createList(alice, { title: 'One', tags: ['party', 'weekend'] });
    await createList(alice, { title: 'Two', tags: ['party'] });
    await createList(bob, { title: 'Bob’s', tags: ['party', 'work'] });

    const res = await as(alice).get('/tags/shopping-lists');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { name: 'party', listCount: 2 },
      { name: 'weekend', listCount: 1 },
    ]);
  });
});

describe('editing and deleting shopping lists', () => {
  it('saves an edit made to the current version, and refuses one made to an older version', async () => {
    const list = await createList(alice, { title: 'Weekend shopping', tags: ['weekend'] });

    const saved = await as(alice).patch(`/shopping-lists/${list.uuid}`, {
      title: 'Saturday shopping',
      description: 'Barbecue',
      tags: ['party'],
      expectedVersion: 1,
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      title: 'Saturday shopping',
      description: 'Barbecue',
      tags: ['party'],
      version: 2,
      updatedByUuid: alice.uuid,
    });

    const before = await snapshotDb();
    const stale = await as(alice).patch(`/shopping-lists/${list.uuid}`, {
      title: 'Sunday shopping',
      expectedVersion: 1,
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({
      code: 'SHOPPING_LIST_CHANGED',
      message: 'This shopping list was changed since you started editing it',
    });
    expect(await snapshotDb()).toEqual(before);
  });

  it('lets the list’s MODs edit it, but not its USERs', async () => {
    const list = await createList(alice);
    await assign(alice, list, bob, 'MOD');
    await assign(alice, list, carol, 'USER');

    expect((await as(bob).patch(`/shopping-lists/${list.uuid}`, { title: 'By Bob' })).status).toBe(
      200,
    );
    const refused = await as(carol).patch(`/shopping-lists/${list.uuid}`, { title: 'By Carol' });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('SHOPPING_LIST_EDIT_FORBIDDEN');
  });

  it('lets only the author and the list’s ADMINs delete it, for everyone', async () => {
    const list = await createList(alice);
    await assign(alice, list, bob, 'MOD');
    await assign(alice, list, carol, 'ADMIN');

    const refused = await as(bob).delete(`/shopping-lists/${list.uuid}`);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('SHOPPING_LIST_DELETE_FORBIDDEN');

    expect((await as(carol).delete(`/shopping-lists/${list.uuid}`)).status).toBe(204);
    expect((await as(alice).get(`/shopping-lists/${list.uuid}`)).body).toEqual(NO_ACCESS);
    expect(await prisma.shoppingListOnUser.count()).toBe(0);
  });
});

describe('sharing shopping lists', () => {
  it('lets ADMINs assign any role and MODs only USER, and lists the assignees oldest first', async () => {
    const list = await createList(alice);

    const byAdmin = await assign(alice, list, bob, 'MOD');
    expect(byAdmin.status).toBe(201);
    expect(byAdmin.body).toMatchObject({ listUuid: list.uuid, userUuid: bob.uuid, role: 'MOD' });

    const notAssignable = await assign(bob, list, carol, 'MOD');
    expect(notAssignable.status).toBe(403);
    expect(notAssignable.body).toEqual({
      code: 'SHOPPING_LIST_ROLE_NOT_ASSIGNABLE',
      message: "Only the shopping list's ADMINs can assign the MOD role",
    });
    expect((await assign(bob, list, carol)).status).toBe(201);

    const res = await as(carol).get(`/shopping-lists/${list.uuid}/assignments`);
    expect(
      res.body.map((a: { username: string; role: string }) => `${a.username}:${a.role}`),
    ).toEqual(['alice:ADMIN', 'bob:MOD', 'carol:USER']);
    expect(await titles(carol)).toEqual(['Weekend shopping']);
  });

  it('refuses USERs, strangers, a second assignment and unknown users', async () => {
    const list = await createList(alice);
    await assign(alice, list, bob, 'USER');
    const dave = await seedUser({ username: 'dave' });

    const byUser = await assign(bob, list, carol);
    expect(byUser.status).toBe(403);
    expect(byUser.body.code).toBe('SHOPPING_LIST_ASSIGN_FORBIDDEN');
    expect((await assign(carol, list, dave)).body).toEqual(NO_ACCESS);

    const again = await assign(alice, list, bob);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('SHOPPING_LIST_ALREADY_ASSIGNED');

    const unknown = await as(alice).post('/shopping-lists/assign', {
      listUuid: list.uuid,
      userUuid: randomUUID(),
    });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('USER_NOT_FOUND');
  });

  it('removes assignments as for memos: leaving, the rules on roles, and never the author', async () => {
    const list = await createList(alice);
    await assign(alice, list, bob, 'USER');
    await assign(alice, list, carol, 'USER');
    const assignment = (of: User) => `/shopping-lists/${list.uuid}/assignments/${of.uuid}`;

    const byUser = await as(bob).delete(assignment(carol));
    expect(byUser.status).toBe(403);
    expect(byUser.body.code).toBe('SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN');

    const author = await as(alice).delete(assignment(alice));
    expect(author.status).toBe(403);
    expect(author.body.code).toBe('SHOPPING_LIST_AUTHOR_NOT_REMOVABLE');

    expect((await as(bob).delete(assignment(bob))).status).toBe(204);
    expect(await titles(bob)).toEqual([]);
    expect((await as(alice).delete(assignment(carol))).status).toBe(204);

    const gone = await as(alice).delete(assignment(carol));
    expect(gone.status).toBe(404);
    expect(gone.body).toEqual({
      code: 'SHOPPING_LIST_NOT_ASSIGNED',
      message: 'The user is not assigned to the shopping list',
    });
  });
});

describe('deleting an account', () => {
  it('deletes the lists the user wrote and every assignment they had or made', async () => {
    const alicesList = await createList(alice, { title: 'Alice’s', tags: ['party'] });
    const bobsList = await createList(bob, { title: 'Bob’s' });
    // Alice's own assignment to Bob's list, one she made on it, and one on her own list.
    expect((await assign(bob, bobsList, alice, 'ADMIN')).status).toBe(201);
    expect((await assign(alice, bobsList, carol, 'USER')).status).toBe(201);
    expect((await assign(alice, alicesList, bob, 'USER')).status).toBe(201);

    expect(await userRepository.deleteUserWithContent(alice.id)).toBe(true);

    expect(await prisma.shoppingList.findMany({ select: { title: true } })).toEqual([
      { title: 'Bob’s' },
    ]);
    // Bob's own assignment stays; Alice's, and the one she made for Carol, are gone.
    expect(
      await prisma.shoppingListOnUser.findMany({ select: { userId: true, assignedById: true } }),
    ).toEqual([{ userId: bob.id, assignedById: bob.id }]);
    expect(await prisma.tag.count()).toBe(1);
  });

  it('forgets who last edited a list, keeping it', async () => {
    const list = await createList(alice);
    await assign(alice, list, bob, 'MOD');
    await as(bob).patch(`/shopping-lists/${list.uuid}`, { title: 'By Bob' });

    expect(await userRepository.deleteUserWithContent(bob.id)).toBe(true);

    const res = await as(alice).get(`/shopping-lists/${list.uuid}`);
    expect(res.body.list).toMatchObject({ title: 'By Bob', updatedByUuid: null });
  });
});
