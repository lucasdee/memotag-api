import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app';
import type { User } from '../../generated/prisma/client';
import { prisma, seedUser } from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

type Titled = { uuid: string; title: string };
type Overview = {
  memoCount: number;
  shoppingListCount: number;
  recentMemos: Titled[];
  recentShoppingLists: Titled[];
};

let alice: User;
let bob: User;

const as = (user: User) => {
  const auth = { Authorization: bearer(user.id) };
  return {
    get: (path: string) => request(app).get(path).set(auth),
    post: (path: string, body: object) => request(app).post(path).set(auth).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set(auth).send(body),
    put: (path: string, body: object) => request(app).put(path).set(auth).send(body),
  };
};

const overviewOf = async (user: User) => {
  const res = await as(user).get('/users/me/overview');
  expect(res.status).toBe(200);
  return res.body as Overview;
};

const titles = (items: Titled[]) => items.map(({ title }) => title);

/** A time long before the test, later for a higher `day`, so any change made now is the latest. */
const past = (day: number) => new Date(Date.UTC(2026, 0, day));

/** A memo of the user's, last edited on a past day. */
const createMemo = async (user: User, title: string, day: number) => {
  const memo = (await as(user).post('/memos/create', { title, content: 'Content' })).body as Titled;
  await prisma.memo.update({ where: { uuid: memo.uuid }, data: { updatedAt: past(day) } });
  return memo;
};

/** A list of the user's with one item, Milk, both last changed on a past day. */
const createList = async (user: User, title: string, day: number) => {
  const list = (await as(user).post('/shopping-lists/create', { title })).body as Titled;
  const items = `/shopping-lists/${list.uuid}/items`;
  const milk = (await as(user).post(items, { name: 'Milk' })).body as { uuid: string };
  const updatedAt = past(day);
  await prisma.shoppingList.update({ where: { uuid: list.uuid }, data: { updatedAt } });
  await prisma.shoppingListItem.update({ where: { uuid: milk.uuid }, data: { updatedAt } });
  return { ...list, items, milk: `${items}/${milk.uuid}` };
};

beforeEach(async () => {
  alice = await seedUser({ username: 'alice' });
  bob = await seedUser({ username: 'bob' });
});

describe('GET /users/me/overview', () => {
  it('needs an access token', async () => {
    expect((await request(app).get('/users/me/overview')).status).toBe(401);
  });

  it('is empty for a user without memos and lists, whatever others have', async () => {
    await createMemo(bob, 'Memo of Bob', 1);
    await createList(bob, 'List of Bob', 1);

    expect(await overviewOf(alice)).toEqual({
      memoCount: 0,
      shoppingListCount: 0,
      recentMemos: [],
      recentShoppingLists: [],
    });
  });

  it('counts every memo and list, but returns only the 5 edited last, last edited first', async () => {
    // Created in another order than they were edited in.
    for (const day of [3, 7, 1, 5, 2, 6, 4]) {
      await createMemo(alice, `Memo ${day}`, day);
      await createList(alice, `List ${day}`, day);
    }

    const overview = await overviewOf(alice);

    expect(overview).toMatchObject({ memoCount: 7, shoppingListCount: 7 });
    expect(titles(overview.recentMemos)).toEqual([
      'Memo 7',
      'Memo 6',
      'Memo 5',
      'Memo 4',
      'Memo 3',
    ]);
    expect(titles(overview.recentShoppingLists)).toEqual([
      'List 7',
      'List 6',
      'List 5',
      'List 4',
      'List 3',
    ]);
  });

  it('includes what others shared, and moves it up when they edit it', async () => {
    const memo = await createMemo(bob, 'Shared memo', 1);
    const list = await createList(bob, 'Shared list', 1);
    await createMemo(bob, 'Memo kept to himself', 9);
    await createList(bob, 'List kept to himself', 9);
    await as(bob).post('/memos/assign', { memoUuid: memo.uuid, userUuid: alice.uuid });
    await as(bob).post('/shopping-lists/assign', { listUuid: list.uuid, userUuid: alice.uuid });
    await createMemo(alice, 'Memo of mine', 2);
    await createList(alice, 'List of mine', 2);
    const before = await overviewOf(alice);
    expect(before).toMatchObject({ memoCount: 2, shoppingListCount: 2 });
    expect(titles(before.recentMemos)).toEqual(['Memo of mine', 'Shared memo']);
    expect(titles(before.recentShoppingLists)).toEqual(['List of mine', 'Shared list']);

    await as(bob).patch(`/memos/${memo.uuid}`, { content: 'Edited' });
    await as(bob).patch(`/shopping-lists/${list.uuid}`, { description: 'Edited' });

    const after = await overviewOf(alice);
    expect(titles(after.recentMemos)).toEqual(['Shared memo', 'Memo of mine']);
    expect(titles(after.recentShoppingLists)).toEqual(['Shared list', 'List of mine']);
  });

  it.each([
    [
      'adding',
      (list: { items: string }) => as(alice).post(list.items, { name: 'Eggs' }),
      { itemCount: 2, checkedCount: 0, completed: false },
    ],
    [
      'editing',
      (list: { milk: string }) => as(alice).patch(list.milk, { name: 'Oat milk' }),
      { itemCount: 1, checkedCount: 0, completed: false },
    ],
    [
      'checking',
      (list: { milk: string }) => as(alice).put(`${list.milk}/checked`, { checked: true }),
      { itemCount: 1, checkedCount: 1, completed: true },
    ],
  ])('moves a list up on %s an item, with its counts', async (_label, change, counts) => {
    const old = await createList(alice, 'Old list', 1);
    await createList(alice, 'Newer list', 2);
    expect(titles((await overviewOf(alice)).recentShoppingLists)).toEqual([
      'Newer list',
      'Old list',
    ]);

    expect((await change(old)).ok).toBe(true);

    const [first, second] = (await overviewOf(alice)).recentShoppingLists;
    expect(first).toMatchObject({ title: 'Old list', ...counts });
    expect(second.title).toBe('Newer list');
  });

  it('places a list without items by its own last change', async () => {
    await createList(alice, 'Old list', 1);
    await as(alice).post('/shopping-lists/create', { title: 'New list' });

    expect(titles((await overviewOf(alice)).recentShoppingLists)).toEqual(['New list', 'Old list']);
  });

  it('leaves out contents and descriptions, which can be long', async () => {
    const memo = await createMemo(alice, 'Groceries', 1);
    const body = { title: 'Weekend shopping', description: 'For the barbecue' };
    const list = (await as(alice).post('/shopping-lists/create', body)).body as Titled;

    const { recentMemos, recentShoppingLists } = await overviewOf(alice);

    expect(recentMemos).toEqual([
      { uuid: memo.uuid, title: 'Groceries', updatedAt: past(1).toISOString() },
    ]);
    expect(recentShoppingLists).toEqual([
      {
        uuid: list.uuid,
        title: 'Weekend shopping',
        itemCount: 0,
        checkedCount: 0,
        completed: false,
      },
    ]);
  });
});
