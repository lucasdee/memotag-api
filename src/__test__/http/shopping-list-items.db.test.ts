import { randomUUID } from 'crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app';
import type { User } from '../../generated/prisma/client';
import type { Role } from '../../generated/prisma/enums';
import { userRepository } from '../../repositories/user.repository';
import { prisma, seedUser, snapshotDb } from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

type Item = {
  uuid: string;
  name: string;
  quantity: number;
  unit: string;
  checked: boolean;
  categoryUuid: string | null;
  productUuid: string | null;
  source: string | null;
};
type List = {
  uuid: string;
  itemCount: number;
  checkedCount: number;
  completed: boolean;
  totalMinor: number | null;
  currency: string;
};

let alice: User;
let bob: User;
let carol: User;
let list: List;

const as = (user: User) => {
  const auth = { Authorization: bearer(user.id) };
  return {
    get: (path: string) => request(app).get(path).set(auth),
    post: (path: string, body: object) => request(app).post(path).set(auth).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set(auth).send(body),
    put: (path: string, body: object) => request(app).put(path).set(auth).send(body),
    delete: (path: string) => request(app).delete(path).set(auth),
  };
};

const items = (of: List = list) => `/shopping-lists/${of.uuid}/items`;

const addItem = async (user: User, body: object, of: List = list) =>
  (await as(user).post(items(of), body)).body as Item;

const check = (user: User, item: Item, checked = true) =>
  as(user).put(`${items()}/${item.uuid}/checked`, { checked });

const assign = (to: User, role: Role) =>
  as(alice).post('/shopping-lists/assign', { listUuid: list.uuid, userUuid: to.uuid, role });

/** The list as `user` sees it, with its counts. */
const listAs = async (user: User = alice) =>
  (await as(user).get(`/shopping-lists/${list.uuid}`)).body.list as List;

beforeEach(async () => {
  alice = await seedUser({ username: 'alice' });
  bob = await seedUser({ username: 'bob', displayName: 'Bob' });
  carol = await seedUser({ username: 'carol' });
  list = (await as(alice).post('/shopping-lists/create', { title: 'Weekend shopping' })).body;
});

describe('adding and reading items', () => {
  it('adds an item with every field, trimmed, which everyone on the list reads, oldest first', async () => {
    await assign(bob, 'USER');

    const res = await as(alice).post(items(), {
      name: '  Milk ',
      description: ' The organic one ',
      variant: ' 3.2 % ',
      quantity: 0.73,
      unit: 'KG',
      unitPriceMinor: 2499,
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      uuid: expect.any(String),
      name: 'Milk',
      description: 'The organic one',
      variant: '3.2 %',
      quantity: 0.73,
      unit: 'KG',
      unitPriceMinor: 2499,
      categoryUuid: null,
      productUuid: null,
      source: null,
      checked: false,
      checkedAt: null,
      checkedByUuid: null,
      checkedByUsername: null,
      checkedByDisplayName: null,
      createdAt: expect.any(String),
    });
    await addItem(alice, { name: 'Bread', description: '   ', variant: ' ' });

    const read = await as(bob).get(items());
    expect(read.status).toBe(200);
    expect(read.body.map((item: Item) => [item.name, item.quantity, item.unit])).toEqual([
      ['Milk', 0.73, 'KG'],
      ['Bread', 1, 'PIECE'],
    ]);
    expect(read.body[1]).toMatchObject({ description: null, variant: null, unitPriceMinor: null });
  });

  it('keeps a quantity’s 2 decimals, as binary floats can’t write some of them exactly', async () => {
    // 0.29 * 100 is 28.999999999999996 and 9999.99 is the most.
    for (const quantity of [0.29, 1.1, 9999.99, 0.01]) {
      expect((await addItem(alice, { name: `Item ${quantity}`, quantity })).quantity).toBe(
        quantity,
      );
    }
  });

  it('lets the list’s MODs add items, but not its USERs or anyone else', async () => {
    await assign(bob, 'MOD');
    await assign(carol, 'USER');
    const dave = await seedUser({ username: 'dave' });

    expect((await as(bob).post(items(), { name: 'Milk' })).status).toBe(201);
    const byUser = await as(carol).post(items(), { name: 'Bread' });
    expect(byUser.status).toBe(403);
    expect(byUser.body.code).toBe('SHOPPING_LIST_EDIT_FORBIDDEN');
    for (const res of [
      await as(dave).post(items(), { name: 'Eggs' }),
      await as(dave).get(items()),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('SHOPPING_LIST_NO_ACCESS');
    }
  });

  it('links an item to a SYSTEM product or one of yours, never to someone else’s', async () => {
    const mod = await seedUser({ username: 'mod', role: 'MOD' });
    const dairy = (await as(mod).post('/shopping-categories', { name: 'Dairy' })).body;
    const milk = (await as(mod).post('/products', { name: 'Milk', source: 'SYSTEM' })).body;
    const mine = (await as(alice).post('/products', { name: 'Oat milk', source: 'CUSTOM' })).body;
    const bobs = (await as(bob).post('/products', { name: 'Soy milk', source: 'CUSTOM' })).body;

    expect(
      await addItem(alice, { name: 'Milk', categoryUuid: dairy.uuid, productUuid: milk.uuid }),
    ).toMatchObject({ categoryUuid: dairy.uuid, productUuid: milk.uuid, source: 'SYSTEM' });
    expect(await addItem(alice, { name: 'Oat milk', productUuid: mine.uuid })).toMatchObject({
      productUuid: mine.uuid,
      source: 'CUSTOM',
    });

    const before = await snapshotDb();
    const others = await as(alice).post(items(), { name: 'Soy milk', productUuid: bobs.uuid });
    expect(others.status).toBe(404);
    expect(others.body).toEqual({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    const category = await as(alice).post(items(), { name: 'Eggs', categoryUuid: randomUUID() });
    expect(category.status).toBe(404);
    expect(category.body.code).toBe('CATEGORY_NOT_FOUND');
    expect(await snapshotDb()).toEqual(before);
  });

  it('refuses a 201st item', async () => {
    const { id: listId } = await prisma.shoppingList.findUniqueOrThrow({
      where: { uuid: list.uuid },
    });
    await prisma.shoppingListItem.createMany({
      data: Array.from({ length: 200 }, (_, i) => ({ listId, name: `Item ${i}` })),
    });

    const res = await as(alice).post(items(), { name: 'One more' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'SHOPPING_LIST_FULL',
      message: 'A shopping list can have at most 200 items',
    });
  });

  it.each([
    ['a name of only spaces', { name: '   ' }],
    ['a quantity of 0', { name: 'Milk', quantity: 0 }],
    ['a quantity over 9999.99', { name: 'Milk', quantity: 10000 }],
    ['a quantity as text', { name: 'Milk', quantity: '2 l' }],
    ['an unknown unit', { name: 'Milk', unit: 'G' }],
    ['a negative price', { name: 'Milk', unitPriceMinor: -1 }],
    ['a price that is not whole', { name: 'Milk', unitPriceMinor: 1.5 }],
    ['the whole item’s price, from before units', { name: 'Milk', priceMinor: 799 }],
    ['an unknown field', { name: 'Milk', checked: true }],
  ])('returns 422 for %s', async (_label, body) => {
    const res = await as(alice).post(items(), body);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('refuses a quantity with more than 2 decimals, which the column would round', async () => {
    const res = await as(alice).post(items(), { name: 'Milk', quantity: 1.005 });

    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({
      'body.quantity': { message: 'Please provide a quantity with at most 2 decimals' },
    });
    expect(await prisma.shoppingListItem.count()).toBe(0);
  });
});

describe('checking items', () => {
  it('lets anyone on the list check an item, keeping who checked it first', async () => {
    await assign(bob, 'USER');
    await assign(carol, 'USER');
    const milk = await addItem(alice, { name: 'Milk' });

    const checked = await check(bob, milk);
    expect(checked.status).toBe(200);
    expect(checked.body).toMatchObject({
      checked: true,
      checkedAt: expect.any(String),
      checkedByUuid: bob.uuid,
      checkedByUsername: 'bob',
      checkedByDisplayName: 'Bob',
    });

    // Carol checks it too, at the same moment in the shop: it stays Bob's.
    expect((await check(carol, milk)).body).toMatchObject({
      checkedByUuid: bob.uuid,
      checkedAt: checked.body.checkedAt,
    });

    expect((await check(carol, milk, false)).body).toMatchObject({
      checked: false,
      checkedAt: null,
      checkedByUuid: null,
    });
  });

  it('counts the items and checked ones, and is completed once all are checked', async () => {
    expect(await listAs()).toMatchObject({ itemCount: 0, checkedCount: 0, completed: false });
    const milk = await addItem(alice, { name: 'Milk' });
    const bread = await addItem(alice, { name: 'Bread' });

    await check(alice, milk);
    expect(await listAs()).toMatchObject({ itemCount: 2, checkedCount: 1, completed: false });

    await check(alice, bread);
    expect(await listAs()).toMatchObject({ itemCount: 2, checkedCount: 2, completed: true });
    const page = await as(alice).get('/shopping-lists');
    expect(page.body.items[0].list).toMatchObject({
      itemCount: 2,
      checkedCount: 2,
      completed: true,
    });

    await check(alice, bread, false);
    expect(await listAs()).toMatchObject({ completed: false });
  });

  it('totals the priced items, each rounded half up to the minor unit', async () => {
    expect(await listAs()).toMatchObject({ totalMinor: null });
    await addItem(alice, { name: 'Bread' });
    expect(await listAs()).toMatchObject({ totalMinor: null });

    // 659.67 rounds to 660, half a grosz up to 1, and 750 is exact; Bread has no price.
    await addItem(alice, { name: 'Ham', quantity: 0.33, unit: 'KG', unitPriceMinor: 1999 });
    await addItem(alice, { name: 'Nails', quantity: 0.5, unitPriceMinor: 1 });
    await addItem(alice, { name: 'Juice', quantity: 3, unit: 'L', unitPriceMinor: 250 });

    expect(await listAs()).toMatchObject({ totalMinor: 1411 });
    const page = await as(alice).get('/shopping-lists');
    expect(page.body.items[0].list).toMatchObject({ totalMinor: 1411 });
  });

  it('doesn’t raise the list’s version, so a title edit made meanwhile still saves', async () => {
    const milk = await addItem(alice, { name: 'Milk' });

    await check(alice, milk);

    const edit = await as(alice).patch(`/shopping-lists/${list.uuid}`, {
      title: 'Saturday',
      expectedVersion: 1,
    });
    expect(edit.status).toBe(200);
  });

  it('answers 404 for an item of another list', async () => {
    const other = (await as(alice).post('/shopping-lists/create', { title: 'Other list' })).body;
    const elsewhere = await addItem(alice, { name: 'Milk' }, other);

    const res = await check(alice, elsewhere);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      code: 'SHOPPING_LIST_ITEM_NOT_FOUND',
      message: 'The shopping list has no such item',
    });
  });
});

describe('changing and deleting items', () => {
  it('changes an item’s fields, null removing the optional ones', async () => {
    const milk = await addItem(alice, {
      name: 'Milk',
      quantity: 2,
      unit: 'L',
      unitPriceMinor: 399,
      variant: '2 %',
    });

    const res = await as(alice).patch(`${items()}/${milk.uuid}`, {
      name: 'Whole milk',
      quantity: 1.5,
      unit: 'PACK',
      unitPriceMinor: null,
      description: 'Fresh',
      variant: '3.2 %',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Whole milk',
      quantity: 1.5,
      unit: 'PACK',
      unitPriceMinor: null,
      description: 'Fresh',
      variant: '3.2 %',
    });
    const removed = await as(alice).patch(`${items()}/${milk.uuid}`, { variant: null });
    expect(removed.body).toMatchObject({ variant: null, description: 'Fresh' });
  });

  it('refuses a variant over 32 characters', async () => {
    const milk = await addItem(alice, { name: 'Milk' });

    for (const res of [
      await as(alice).post(items(), { name: 'Bread', variant: 'v'.repeat(33) }),
      await as(alice).patch(`${items()}/${milk.uuid}`, { variant: 'v'.repeat(33) }),
    ]) {
      expect(res.status).toBe(422);
      expect(res.body.details['body.variant'].message).toContain(
        'Please provide a variant that is at most 32 characters long',
      );
    }
  });

  it('refuses to remove a quantity or a unit, which every item has', async () => {
    const milk = await addItem(alice, { name: 'Milk' });

    for (const changes of [{ quantity: null }, { unit: null }]) {
      expect((await as(alice).patch(`${items()}/${milk.uuid}`, changes)).status).toBe(422);
    }
  });

  it('lets only editors change or delete items, and answers 404 for unknown ones', async () => {
    await assign(bob, 'USER');
    const milk = await addItem(alice, { name: 'Milk' });

    expect((await as(bob).patch(`${items()}/${milk.uuid}`, { name: 'Mlk' })).status).toBe(403);
    expect((await as(bob).delete(`${items()}/${milk.uuid}`)).status).toBe(403);

    expect((await as(alice).delete(`${items()}/${milk.uuid}`)).status).toBe(204);
    const gone = await as(alice).delete(`${items()}/${milk.uuid}`);
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('SHOPPING_LIST_ITEM_NOT_FOUND');
    expect((await as(alice).patch(`${items()}/${randomUUID()}`, { name: 'X' })).status).toBe(404);
  });
});

describe('the list’s currency', () => {
  const setCurrency = (user: User, currency: string) =>
    as(user).put(`/shopping-lists/${list.uuid}/currency`, { currency });

  it('lets editors change it, without raising the version, while no item has a price', async () => {
    await assign(bob, 'MOD');
    await addItem(alice, { name: 'Milk' });

    const res = await setCurrency(bob, 'EUR');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ currency: 'EUR', version: 1, updatedByUuid: bob.uuid });
    expect(await listAs()).toMatchObject({ currency: 'EUR' });
  });

  it('refuses another currency once an item has a price, but takes the same one', async () => {
    await addItem(alice, { name: 'Milk', unitPriceMinor: 399 });
    const before = await snapshotDb();

    const res = await setCurrency(alice, 'JPY');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'SHOPPING_LIST_CURRENCY_LOCKED',
      message: "The currency can't change once items have prices",
    });
    expect(await snapshotDb()).toEqual(before);
    expect((await setCurrency(alice, 'USD')).status).toBe(200);
  });

  it('refuses USERs of the list, and a currency the runtime doesn’t know', async () => {
    await assign(bob, 'USER');

    const byUser = await setCurrency(bob, 'EUR');
    expect(byUser.status).toBe(403);
    expect(byUser.body.code).toBe('SHOPPING_LIST_EDIT_FORBIDDEN');
    expect((await setCurrency(alice, 'ABC')).status).toBe(422);
    expect((await setCurrency(alice, 'eur')).status).toBe(422);
    expect(await listAs()).toMatchObject({ currency: 'USD' });
  });
});

describe('searching lists by item name', () => {
  it('finds a list by the name of one of its items, ignoring case and accents', async () => {
    await addItem(alice, { name: 'Crème fraîche' });
    await as(alice).post('/shopping-lists/create', { title: 'Other list' });

    const res = await as(alice).get('/shopping-lists?q=CREME');

    expect(res.body.items.map((i: { list: { title: string } }) => i.list.title)).toEqual([
      'Weekend shopping',
    ]);
  });
});

describe('what deleting things leaves on items', () => {
  it('keeps the item, without the category, the product or the user who checked it', async () => {
    const mod = await seedUser({ username: 'mod', role: 'MOD' });
    await assign(bob, 'USER');
    const dairy = (await as(mod).post('/shopping-categories', { name: 'Dairy' })).body;
    const milk = (await as(mod).post('/products', { name: 'Milk', source: 'SYSTEM' })).body;
    const item = await addItem(alice, {
      name: 'Milk',
      categoryUuid: dairy.uuid,
      productUuid: milk.uuid,
    });
    await check(bob, item);

    await as(mod).delete(`/shopping-categories/${dairy.uuid}`);
    await as(mod).delete(`/products/${milk.uuid}`);
    expect(await userRepository.deleteUserWithContent(bob.id)).toBe(true);

    const [kept] = (await as(alice).get(items())).body;
    expect(kept).toMatchObject({
      name: 'Milk',
      categoryUuid: null,
      productUuid: null,
      source: null,
      checked: true,
      checkedByUuid: null,
    });
  });

  it('deletes the items with their list, and unlinks a deleted user’s own product', async () => {
    const mine = (await as(bob).post('/products', { name: 'Oat milk', source: 'CUSTOM' })).body;
    await assign(bob, 'MOD');
    const item = await addItem(bob, { name: 'Oat milk', productUuid: mine.uuid });
    expect(item.source).toBe('CUSTOM');

    expect(await userRepository.deleteUserWithContent(bob.id)).toBe(true);
    expect((await as(alice).get(items())).body[0]).toMatchObject({ productUuid: null });

    await as(alice).delete(`/shopping-lists/${list.uuid}`);
    expect(await prisma.shoppingListItem.count()).toBe(0);
  });
});
