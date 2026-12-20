import { randomUUID } from 'crypto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import app from '../../app';
import type { User } from '../../generated/prisma/client';
import { catalogRepository } from '../../repositories/catalog.repository';
import { userRepository } from '../../repositories/user.repository';
import { prisma, seedUser, snapshotDb } from '../helpers/test-db';
import { bearer } from '../helpers/tokens';

type Category = { uuid: string; name: string; icon: string | null };
type Product = {
  uuid: string;
  name: string;
  categoryUuid: string | null;
  source: string;
  variants: string[];
  defaultVariant: string | null;
};

/** `count` different variants. */
const variantList = (count: number) => Array.from({ length: count }, (_, i) => `${i + 1} l`);

let user: User;
let mod: User;

/** Requests as `caller`. */
const as = (caller: User) => {
  const auth = { Authorization: bearer(caller.id) };
  return {
    get: (path: string) => request(app).get(path).set(auth),
    post: (path: string, body: object) => request(app).post(path).set(auth).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set(auth).send(body),
    put: (path: string, body: object) => request(app).put(path).set(auth).send(body),
    delete: (path: string) => request(app).delete(path).set(auth),
  };
};

const MOD_ONLY = {
  code: 'CATALOG_MOD_ONLY',
  message: 'Only MODs and admins can change the shopping categories and system products',
};

const addCategory = async (name: string): Promise<Category> =>
  (await as(mod).post('/shopping-categories', { name })).body as Category;

const categoryNames = async () =>
  ((await as(user).get('/shopping-categories')).body as Category[]).map(({ name }) => name);

const addProduct = async (
  caller: User,
  name: string,
  source: 'SYSTEM' | 'CUSTOM',
  categoryUuid?: string,
): Promise<Product> =>
  (await as(caller).post('/products', { name, source, categoryUuid })).body as Product;

/** The products `caller` finds with `query`, as "name/source". */
const productsFound = async (query = '', caller: User = user) =>
  ((await as(caller).get(`/products${query}`)).body as Product[]).map(
    ({ name, source }) => `${name}/${source}`,
  );

beforeEach(async () => {
  user = await seedUser({ username: 'user' });
  mod = await seedUser({ username: 'mod', role: 'MOD' });
});

describe('shopping categories', () => {
  it('returns 401 without a token', async () => {
    expect((await request(app).get('/shopping-categories')).status).toBe(401);
  });

  it('a MOD adds categories, trimmed, which everyone lists in the order they were added', async () => {
    const res = await as(mod).post('/shopping-categories', { name: '  Dairy ' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ uuid: expect.any(String), name: 'Dairy', icon: null });
    await addCategory('Bakery');
    expect(await categoryNames()).toEqual(['Dairy', 'Bakery']);
  });

  it('an ADMIN manages them too', async () => {
    const admin = await seedUser({ username: 'admin', role: 'ADMIN' });

    expect((await as(admin).post('/shopping-categories', { name: 'Dairy' })).status).toBe(201);
  });

  it('refuses a USER every change, changing nothing', async () => {
    const dairy = await addCategory('Dairy');
    const before = await snapshotDb();

    const responses = [
      await as(user).post('/shopping-categories', { name: 'Bakery' }),
      await as(user).patch(`/shopping-categories/${dairy.uuid}`, { name: 'Milk' }),
      await as(user).patch(`/shopping-categories/${dairy.uuid}`, { icon: 'DAIRY' }),
      await as(user).delete(`/shopping-categories/${dairy.uuid}`),
      await as(user).put('/shopping-categories/order', { uuids: [dairy.uuid] }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body).toEqual(MOD_ONLY);
    }
    expect(await snapshotDb()).toEqual(before);
  });

  it('refuses a name taken ignoring case and accents, and a name of only spaces', async () => {
    const cafe = await addCategory('Café');
    await addCategory('Bakery');

    const taken = await as(mod).post('/shopping-categories', { name: 'CAFE' });
    expect(taken.status).toBe(409);
    expect(taken.body).toEqual({
      code: 'CATEGORY_NAME_TAKEN',
      message: 'A category with this name already exists',
    });
    const renamed = await as(mod).patch(`/shopping-categories/${cafe.uuid}`, { name: 'bakery' });
    expect(renamed.status).toBe(409);

    const blank = await as(mod).post('/shopping-categories', { name: '   ' });
    expect(blank.status).toBe(422);
    expect(blank.body.details).toHaveProperty(['body.name']);
  });

  it('checks the length again after NFC, which makes some names longer', async () => {
    // 64 characters as sent, 192 in NFC: U+FB2C becomes three.
    const res = await as(mod).post('/shopping-categories', { name: 'שּׁ'.repeat(64) });

    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({
      'body.name': { message: 'Please provide a name that is at most 64 characters long' },
    });
    expect(await categoryNames()).toEqual([]);
  });

  it('renames a category, and answers 404 for one that does not exist', async () => {
    const dairy = await addCategory('Dairy');

    const res = await as(mod).patch(`/shopping-categories/${dairy.uuid}`, { name: 'Milk & eggs' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uuid: dairy.uuid, name: 'Milk & eggs', icon: null });

    const missing = await as(mod).patch(`/shopping-categories/${randomUUID()}`, { name: 'X' });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found' });
  });

  it('gives a category an icon when adding it or later; a change keeps what it leaves out', async () => {
    const added = await as(mod).post('/shopping-categories', { name: 'Dairy', icon: 'DAIRY' });
    expect(added.status).toBe(201);
    expect(added.body).toEqual({ uuid: expect.any(String), name: 'Dairy', icon: 'DAIRY' });
    const dairy = added.body as Category;
    const change = async (body: object) =>
      (await as(mod).patch(`/shopping-categories/${dairy.uuid}`, body)).body as Category;

    expect(await change({ name: 'Milk' })).toEqual({ ...dairy, name: 'Milk' });
    expect(await change({ icon: 'BREAD' })).toEqual({ ...dairy, name: 'Milk', icon: 'BREAD' });
    expect(await change({})).toEqual({ ...dairy, name: 'Milk', icon: 'BREAD' });
    expect(await change({ icon: null })).toEqual({ ...dairy, name: 'Milk', icon: null });
    expect((await as(user).get('/shopping-categories')).body).toEqual([
      { ...dairy, name: 'Milk', icon: null },
    ]);
  });

  it('refuses an icon it does not know, changing nothing', async () => {
    const dairy = await addCategory('Dairy');

    const responses = [
      await as(mod).post('/shopping-categories', { name: 'Bakery', icon: 'CAKE' }),
      await as(mod).patch(`/shopping-categories/${dairy.uuid}`, { icon: 'dairy' }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(422);
      expect(res.body.details).toHaveProperty(['body.icon']);
    }
    expect((await as(user).get('/shopping-categories')).body).toEqual([dairy]);
  });

  it('reorders the categories; one added later goes last', async () => {
    const a = await addCategory('A');
    const b = await addCategory('B');
    const c = await addCategory('C');

    const res = await as(mod).put('/shopping-categories/order', {
      uuids: [c.uuid, a.uuid.toUpperCase(), b.uuid],
    });

    expect(res.status).toBe(200);
    expect((res.body as Category[]).map(({ name }) => name)).toEqual(['C', 'A', 'B']);
    await addCategory('D');
    expect(await categoryNames()).toEqual(['C', 'A', 'B', 'D']);
  });

  it('refuses an order that misses, adds or repeats a category, changing nothing', async () => {
    const a = await addCategory('A');
    const b = await addCategory('B');
    const order = (uuids: string[]) => as(mod).put('/shopping-categories/order', { uuids });

    for (const uuids of [[b.uuid], [b.uuid, a.uuid, randomUUID()]]) {
      const res = await order(uuids);
      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        code: 'CATEGORY_ORDER_CHANGED',
        message: 'The categories were changed meanwhile; load them again to order them',
      });
    }
    const repeated = await order([b.uuid, b.uuid]);
    expect(repeated.status).toBe(422);
    expect(repeated.body.details).toHaveProperty(['body.uuids']);

    expect(await categoryNames()).toEqual(['A', 'B']);
  });

  it('deletes a category, leaving its products without one', async () => {
    const dairy = await addCategory('Dairy');
    const milk = await addProduct(mod, 'Milk', 'SYSTEM', dairy.uuid);
    const oat = await addProduct(user, 'Oat milk', 'CUSTOM', dairy.uuid);
    expect(milk.categoryUuid).toBe(dairy.uuid);

    expect((await as(mod).delete(`/shopping-categories/${dairy.uuid}`)).status).toBe(204);
    expect((await as(mod).delete(`/shopping-categories/${dairy.uuid}`)).status).toBe(404);

    expect((await as(user).get('/products')).body).toEqual([
      { ...milk, categoryUuid: null },
      { ...oat, categoryUuid: null },
    ]);
  });
});

describe('products', () => {
  it('lists the SYSTEM products and only your own CUSTOM ones, by name, SYSTEM first', async () => {
    const other = await seedUser({ username: 'other' });
    await addProduct(mod, 'Milk', 'SYSTEM');
    await addProduct(mod, 'Bread', 'SYSTEM');
    await addProduct(user, 'Almonds', 'CUSTOM');
    await addProduct(user, 'Milk', 'CUSTOM');
    await addProduct(other, 'Cheese', 'CUSTOM');

    expect(await productsFound()).toEqual([
      'Almonds/CUSTOM',
      'Bread/SYSTEM',
      'Milk/SYSTEM',
      'Milk/CUSTOM',
    ]);
    expect(await productsFound('?source=system')).toEqual(['Bread/SYSTEM', 'Milk/SYSTEM']);
    expect(await productsFound('?source=mine')).toEqual(['Almonds/CUSTOM', 'Milk/CUSTOM']);
  });

  it('searches names ignoring case and accents, matching wildcards literally, and pages', async () => {
    await addProduct(mod, 'Crème fraîche', 'SYSTEM');
    await addProduct(mod, '100% juice', 'SYSTEM');
    await addProduct(user, 'Cream', 'CUSTOM');
    await addProduct(user, 'Ice cream', 'CUSTOM');

    expect(await productsFound('?search=CREME')).toEqual(['Crème fraîche/SYSTEM']);
    expect(await productsFound('?search=cre')).toEqual([
      'Cream/CUSTOM',
      'Crème fraîche/SYSTEM',
      'Ice cream/CUSTOM',
    ]);
    expect(await productsFound('?search=%25')).toEqual(['100% juice/SYSTEM']);
    expect(await productsFound('?limit=2&offset=1')).toEqual([
      'Cream/CUSTOM',
      'Crème fraîche/SYSTEM',
    ]);
  });

  it('lets anyone add their own products, but only MODs and ADMINs SYSTEM ones', async () => {
    const dairy = await addCategory('Dairy');

    const own = await as(user).post('/products', {
      name: ' Oat milk ',
      categoryUuid: dairy.uuid,
      source: 'CUSTOM',
    });
    expect(own.status).toBe(201);
    expect(own.body).toEqual({
      uuid: expect.any(String),
      name: 'Oat milk',
      categoryUuid: dairy.uuid,
      unit: 'PIECE',
      variants: [],
      defaultVariant: null,
      source: 'CUSTOM',
    });

    const before = await snapshotDb();
    const refused = await as(user).post('/products', { name: 'Milk', source: 'SYSTEM' });
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual(MOD_ONLY);
    expect(await snapshotDb()).toEqual(before);
  });

  it('keeps names unique among the SYSTEM products and among each user’s own', async () => {
    const other = await seedUser({ username: 'other' });
    await addProduct(mod, 'Milk', 'SYSTEM');
    await addProduct(user, 'Oat milk', 'CUSTOM');

    const taken = {
      code: 'PRODUCT_NAME_TAKEN',
      message: 'A product with this name already exists',
    };
    const system = await as(mod).post('/products', { name: 'MILK', source: 'SYSTEM' });
    expect(system.status).toBe(409);
    expect(system.body).toEqual(taken);
    const mine = await as(user).post('/products', { name: 'oat milk', source: 'CUSTOM' });
    expect(mine.status).toBe(409);
    expect(mine.body).toEqual(taken);

    expect((await as(other).post('/products', { name: 'Oat milk', source: 'CUSTOM' })).status).toBe(
      201,
    );
    expect((await as(user).post('/products', { name: 'Milk', source: 'CUSTOM' })).status).toBe(201);
  });

  it('keeps the unit a product’s items start with, in both catalogs and their search', async () => {
    const ham = (await as(mod).post('/products', { name: 'Ham', unit: 'KG', source: 'SYSTEM' }))
      .body;
    const oat = (
      await as(user).post('/products', { name: 'Oat milk', unit: 'L', source: 'CUSTOM' })
    ).body;
    expect([ham.unit, oat.unit]).toEqual(['KG', 'L']);

    expect((await as(user).patch(`/products/${oat.uuid}`, { unit: 'PACK' })).body.unit).toBe(
      'PACK',
    );
    expect((await as(mod).patch(`/products/${ham.uuid}`, { name: 'Smoked ham' })).body.unit).toBe(
      'KG',
    );

    const found = (await as(user).get('/products')).body as { name: string; unit: string }[];
    expect(found.map(({ name, unit }) => `${name}/${unit}`)).toEqual([
      'Oat milk/PACK',
      'Smoked ham/KG',
    ]);
  });

  it('keeps a product’s variants, trimmed and without duplicates, and its default', async () => {
    const res = await as(user).post('/products', {
      name: 'Bin bags',
      variants: [' 35 l', '60 l', '60 L', ' ', '120 l'],
      defaultVariant: '60 L ',
      source: 'CUSTOM',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ variants: ['35 l', '60 l', '120 l'], defaultVariant: '60 l' });
    expect((await as(user).get('/products?search=bin')).body).toEqual([res.body]);
  });

  it('changes the variants and the default, each checked against the other', async () => {
    const bags = (
      await as(mod).post('/products', {
        name: 'Bin bags',
        variants: ['35 l', '60 l'],
        defaultVariant: '60 l',
        source: 'SYSTEM',
      })
    ).body as Product;
    const change = async (body: object) => {
      const res = await as(mod).patch(`/products/${bags.uuid}`, body);
      expect(res.status).toBe(200);
      return [res.body.variants, res.body.defaultVariant];
    };

    expect(await change({ name: 'Rubbish bags' })).toEqual([['35 l', '60 l'], '60 l']);
    expect(await change({ variants: ['35 l', '60 l', '120 l'] })).toEqual([
      ['35 l', '60 l', '120 l'],
      '60 l',
    ]);
    expect(await change({ defaultVariant: '120 L' })).toEqual([['35 l', '60 l', '120 l'], '120 l']);
    // Removing the default's variant removes the default too.
    expect(await change({ variants: ['35 l', '60 l'] })).toEqual([['35 l', '60 l'], null]);
    expect(await change({ variants: ['80 l'], defaultVariant: '80 l' })).toEqual([
      ['80 l'],
      '80 l',
    ]);
    expect(await change({ defaultVariant: null })).toEqual([['80 l'], null]);
    expect(await change({ variants: [] })).toEqual([[], null]);
  });

  it('refuses a default that is not one of the variants, changing nothing', async () => {
    const bags = (
      await as(user).post('/products', { name: 'Bin bags', variants: ['35 l'], source: 'CUSTOM' })
    ).body as Product;
    const before = await snapshotDb();

    for (const res of [
      await as(user).post('/products', { name: 'Bags', defaultVariant: '35 l', source: 'CUSTOM' }),
      await as(user).patch(`/products/${bags.uuid}`, { defaultVariant: '60 l' }),
      await as(user).patch(`/products/${bags.uuid}`, {
        variants: ['60 l'],
        defaultVariant: '35 l',
      }),
    ]) {
      expect(res.status).toBe(422);
      expect(res.body.details).toEqual({
        'body.defaultVariant': {
          message: 'Please provide a default variant that is one of the variants',
        },
      });
    }
    expect(await snapshotDb()).toEqual(before);
  });

  it('never reports a default that is not one of the variants', async () => {
    const bags = (
      await as(user).post('/products', { name: 'Bin bags', variants: ['35 l'], source: 'CUSTOM' })
    ).body as Product;
    // What two PATCHes at the same moment could leave: each checked before the other wrote.
    await prisma.$executeRaw`UPDATE user_products SET defaultVariant = '60 l'`;

    expect((await as(user).get('/products')).body).toEqual([bags]);
    const renamed = await as(user).patch(`/products/${bags.uuid}`, { name: 'Rubbish bags' });
    expect(renamed.body).toEqual({ ...bags, name: 'Rubbish bags', defaultVariant: null });
  });

  it('answers 404 for a product deleted while its variants are changed', async () => {
    const bags = (
      await as(user).post('/products', { name: 'Bin bags', variants: ['35 l'], source: 'CUSTOM' })
    ).body as Product;
    const findVariants = catalogRepository.findVariants.bind(catalogRepository);
    // The product goes after its rights are checked, before its variants are read.
    const spy = vi
      .spyOn(catalogRepository, 'findVariants')
      .mockImplementationOnce(async (...args) => {
        await prisma.userProduct.deleteMany();
        return findVariants(...args);
      });

    const res = await as(user).patch(`/products/${bags.uuid}`, { defaultVariant: '35 l' });
    spy.mockRestore();

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
  });

  it('reads a product from before variants as having none', async () => {
    const milk = await addProduct(mod, 'Milk', 'SYSTEM');
    // What the release before variants writes: neither column.
    await prisma.$executeRaw`UPDATE system_products SET variants = NULL, defaultVariant = NULL`;

    expect(milk).toMatchObject({ variants: [], defaultVariant: null });
    expect((await as(user).get('/products')).body).toEqual([milk]);
    const renamed = await as(mod).patch(`/products/${milk.uuid}`, { name: 'Whole milk' });
    expect(renamed.body).toEqual({ ...milk, name: 'Whole milk' });
  });

  it('answers 404 for a category that does not exist', async () => {
    const res = await as(user).post('/products', {
      name: 'Oat milk',
      categoryUuid: randomUUID(),
      source: 'CUSTOM',
    });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found' });
  });

  it('changes and deletes your own product, while nobody else finds it', async () => {
    const other = await seedUser({ username: 'other' });
    const dairy = await addCategory('Dairy');
    const oat = await addProduct(user, 'Oat milk', 'CUSTOM');
    const path = `/products/${oat.uuid}`;

    const changed = await as(user).patch(path, { name: 'Oat drink', categoryUuid: dairy.uuid });
    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ ...oat, name: 'Oat drink', categoryUuid: dairy.uuid });
    expect((await as(user).patch(path, { categoryUuid: null })).body.categoryUuid).toBeNull();

    const before = await snapshotDb();
    const notFound = { code: 'PRODUCT_NOT_FOUND', message: 'Product not found' };
    for (const res of [await as(other).patch(path, { name: 'Mine' }), await as(mod).delete(path)]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual(notFound);
    }
    expect(await snapshotDb()).toEqual(before);

    expect((await as(user).delete(path)).status).toBe(204);
    expect((await as(user).delete(path)).status).toBe(404);
  });

  it('lets only MODs and ADMINs change or delete SYSTEM products', async () => {
    const milk = await addProduct(mod, 'Milk', 'SYSTEM');
    const path = `/products/${milk.uuid}`;
    const before = await snapshotDb();

    for (const res of [await as(user).patch(path, { name: 'Mlk' }), await as(user).delete(path)]) {
      expect(res.status).toBe(403);
      expect(res.body).toEqual(MOD_ONLY);
    }
    expect(await snapshotDb()).toEqual(before);

    expect((await as(mod).patch(path, { name: 'Whole milk' })).body.name).toBe('Whole milk');
    expect((await as(mod).delete(path)).status).toBe(204);
    expect(await productsFound()).toEqual([]);
  });

  it('refuses to rename a product to a name taken, or to only spaces', async () => {
    await addProduct(user, 'Oat milk', 'CUSTOM');
    const almonds = await addProduct(user, 'Almonds', 'CUSTOM');

    const taken = await as(user).patch(`/products/${almonds.uuid}`, { name: 'OAT MILK' });
    expect(taken.status).toBe(409);
    const blank = await as(user).patch(`/products/${almonds.uuid}`, { name: ' ' });
    expect(blank.status).toBe(422);
  });

  it('deletes a user’s own products with their account', async () => {
    await addProduct(user, 'Oat milk', 'CUSTOM');
    await addProduct(mod, 'Milk', 'SYSTEM');

    expect(await userRepository.deleteUserWithContent(user.id)).toBe(true);

    expect(await prisma.userProduct.count()).toBe(0);
    expect(await prisma.systemProduct.count()).toBe(1);
  });

  it.each([
    ['an unknown source', { name: 'Milk', source: 'SHARED' }],
    ['an unknown unit', { name: 'Milk', source: 'CUSTOM', unit: 'G' }],
    ['a name longer than 64 characters', { name: 'm'.repeat(65), source: 'CUSTOM' }],
    ['an unknown field', { name: 'Milk', source: 'CUSTOM', price: 1 }],
    ['more than 20 variants', { name: 'Milk', source: 'CUSTOM', variants: variantList(21) }],
    [
      'a variant over 32 characters',
      { name: 'Milk', source: 'CUSTOM', variants: ['v'.repeat(33)] },
    ],
    ['an empty variant', { name: 'Milk', source: 'CUSTOM', variants: [''] }],
    ['a variant that is not text', { name: 'Milk', source: 'CUSTOM', variants: [60] }],
  ])('returns 422 for %s', async (_label, body) => {
    const res = await as(user).post('/products', body);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('checks a variant’s length again after NFC, which makes some labels longer', async () => {
    // U+FB2C is one character that NFC turns into three.
    const res = await as(user).post('/products', {
      name: 'Milk',
      source: 'CUSTOM',
      variants: ['שּׁ'.repeat(11)],
    });

    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({
      'body.variants': { message: 'Please provide a variant that is at most 32 characters long' },
    });
  });

  it.each([['search='], ['source=everyone'], ['limit=51'], ['offset=-1']])(
    'returns 422 for ?%s',
    async (query) => {
      expect((await as(user).get(`/products?${query}`)).status).toBe(422);
    },
  );
});
