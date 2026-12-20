import { prisma } from '../config/db';
import { Prisma } from '../generated/prisma/client';
import type { CategoryIcon, ItemUnit } from '../generated/prisma/enums';
import type {
  ShoppingCategoryGetPayload,
  ShoppingCategoryOrderByWithRelationInput,
  ShoppingCategorySelect,
  SystemProductGetPayload,
  SystemProductSelect,
  UserProductSelect,
} from '../generated/prisma/models';
import { isPrismaError } from '../utils/prismaError';
import { likeContaining } from '../utils/like';
import { retryOnWriteConflict } from '../utils/retryOnWriteConflict';

/** Allowlist of category fields returned to API clients. */
export const publicCategorySelect = {
  uuid: true,
  name: true,
  icon: true,
} satisfies ShoppingCategorySelect;

/** Allowlist of product fields returned to API clients; the category by its uuid. */
const publicProductSelect = {
  uuid: true,
  name: true,
  unit: true,
  variants: true,
  defaultVariant: true,
  category: { select: { uuid: true } },
} satisfies SystemProductSelect & UserProductSelect;

type PublicCategory = ShoppingCategoryGetPayload<{ select: typeof publicCategorySelect }>;
export type PublicProduct = SystemProductGetPayload<{ select: typeof publicProductSelect }>;

/** Which products to list: everyone's and the user's own, or only one of them. */
export type ProductSource = 'all' | 'system' | 'mine';

/** A product as `searchProducts` returns it, with where it comes from. */
export type ProductRow = {
  uuid: string;
  name: string;
  categoryUuid: string | null;
  unit: ItemUnit;
  variants: Prisma.JsonValue;
  defaultVariant: string | null;
  source: 'SYSTEM' | 'CUSTOM';
};

/** For permission checks only: which catalog a product is in and, for a user's own, whose. */
type ProductOwner = { source: 'SYSTEM' } | { source: 'CUSTOM'; userId: number };

/** Fields of a category to change. Undefined ones stay; a null icon removes it. */
type CategoryChanges = { name?: string; icon?: CategoryIcon | null };

/** Fields of a product to change. Undefined ones stay; null removes the category or default. */
type ProductChanges = {
  name?: string;
  categoryId?: number | null;
  unit?: ItemUnit;
  variants?: string[];
  defaultVariant?: string | null;
};

/** A new product's fields; the unit and variants may be left out. */
type NewProduct = ProductChanges & { name: string; categoryId: number | null };

/** Categories in their order: by position, then name for equal positions. */
const categoryOrder = [
  { position: 'asc' },
  { name: 'asc' },
] satisfies ShoppingCategoryOrderByWithRelationInput[];

/** Runs an update by a unique field, returning null instead of failing when the row is gone. */
const unlessGone = async <T>(update: Promise<T>): Promise<T | null> => {
  try {
    return await update;
  } catch (err) {
    if (isPrismaError(err, 'P2025')) return null;
    throw err;
  }
};

class CatalogRepository {
  async listCategories(): Promise<PublicCategory[]> {
    return prisma.shoppingCategory.findMany({
      orderBy: categoryOrder,
      select: publicCategorySelect,
    });
  }

  /**
   * Adds a category after all the others. Two added at the same time may get the same position,
   * and are then ordered by name. A duplicate name fails on the unique index (P2002).
   */
  async createCategory(name: string, icon?: CategoryIcon): Promise<PublicCategory> {
    const { _max } = await prisma.shoppingCategory.aggregate({ _max: { position: true } });
    return prisma.shoppingCategory.create({
      data: { name, icon, position: (_max.position ?? -1) + 1 },
      select: publicCategorySelect,
    });
  }

  /** Changes a category; null if it doesn't exist. A duplicate name fails with P2002. */
  async updateCategory(uuid: string, changes: CategoryChanges): Promise<PublicCategory | null> {
    return unlessGone(
      prisma.shoppingCategory.update({
        where: { uuid },
        data: changes,
        select: publicCategorySelect,
      }),
    );
  }

  /** Deletes a category, leaving its products without one. False if it didn't exist. */
  async deleteCategory(uuid: string): Promise<boolean> {
    const { count } = await prisma.shoppingCategory.deleteMany({ where: { uuid } });
    return count === 1;
  }

  /** For relations only: a category's internal id, or null if it doesn't exist. */
  async findCategoryId(uuid: string): Promise<number | null> {
    const category = await prisma.shoppingCategory.findUnique({
      where: { uuid },
      select: { id: true },
    });
    return category?.id ?? null;
  }

  /**
   * Gives the categories the order of `uuids` (lowercase, each once) and returns them in it.
   * Returns null, changing nothing, unless `uuids` are exactly the categories there are: one was
   * added or deleted since the caller loaded them. The categories are locked while they are
   * compared and moved, so none can be added or deleted in between.
   */
  async reorderCategories(uuids: string[]): Promise<PublicCategory[] | null> {
    return retryOnWriteConflict(() =>
      prisma.$transaction(async (tx) => {
        const current = await tx.$queryRaw<{ uuid: string }[]>`
          SELECT uuid FROM shopping_categories FOR UPDATE`;
        const known = new Set(current.map(({ uuid }) => uuid));
        if (uuids.length !== known.size || !uuids.every((uuid) => known.has(uuid))) return null;
        for (const [position, uuid] of uuids.entries()) {
          await tx.shoppingCategory.update({
            where: { uuid },
            data: { position },
            select: { id: true },
          });
        }
        return tx.shoppingCategory.findMany({
          orderBy: categoryOrder,
          select: publicCategorySelect,
        });
      }),
    );
  }

  /**
   * Products by name, then SYSTEM before CUSTOM: the system ones and the user's own, or only one
   * of them, optionally only those whose name contains `search` (ignoring case and accents, as
   * both tables are utf8mb4_unicode_ci), and paged. One query over both tables, so a page is
   * cut from the merged order.
   */
  async searchProducts(
    userId: number,
    {
      search,
      source,
      limit,
      offset,
    }: { search?: string; source: ProductSource; limit: number; offset: number },
  ): Promise<ProductRow[]> {
    const matches = search ? Prisma.sql`p.name LIKE ${likeContaining(search)}` : Prisma.sql`TRUE`;
    const parts: Prisma.Sql[] = [];
    if (source !== 'mine') {
      parts.push(Prisma.sql`
        SELECT p.uuid, p.name, c.uuid AS categoryUuid, p.unit, CAST(p.variants AS CHAR) AS variants,
          p.defaultVariant, 'SYSTEM' AS source
        FROM system_products p LEFT JOIN shopping_categories c ON c.id = p.categoryId
        WHERE ${matches}`);
    }
    if (source !== 'system') {
      parts.push(Prisma.sql`
        SELECT p.uuid, p.name, c.uuid AS categoryUuid, p.unit, CAST(p.variants AS CHAR) AS variants,
          p.defaultVariant, 'CUSTOM' AS source
        FROM user_products p LEFT JOIN shopping_categories c ON c.id = p.categoryId
        WHERE p.userId = ${userId} AND ${matches}`);
    }
    const rows = await prisma.$queryRaw<(ProductRow & { variants: string | null })[]>`
      ${Prisma.join(parts, ' UNION ALL ')}
      ORDER BY name, source DESC, uuid
      LIMIT ${limit} OFFSET ${offset}`;
    // The variants are cast to text above, as raw queries return a JSON column parsed on MySQL (a
    // JSON type) but as text on MariaDB (a LONGTEXT): this way both give text, and the db tests,
    // which run on MariaDB, run the same code as production on MySQL.
    return rows.map((row) => ({
      ...row,
      variants: row.variants && (JSON.parse(row.variants) as string[]),
    }));
  }

  /** For permission checks only: the catalog a product is in, or null if there is none. */
  async findProductOwner(uuid: string): Promise<ProductOwner | null> {
    if (await prisma.systemProduct.findUnique({ where: { uuid }, select: { id: true } })) {
      return { source: 'SYSTEM' };
    }
    const own = await prisma.userProduct.findUnique({ where: { uuid }, select: { userId: true } });
    return own && { source: 'CUSTOM', userId: own.userId };
  }

  /**
   * For relations only: the internal id of the SYSTEM product with this uuid, or of the user's
   * own one; null for anything else, another user's products included.
   */
  async findProductRef(
    uuid: string,
    userId: number,
  ): Promise<{ systemProductId: number } | { userProductId: number } | null> {
    const system = await prisma.systemProduct.findUnique({ where: { uuid }, select: { id: true } });
    if (system) return { systemProductId: system.id };
    const own = await prisma.userProduct.findFirst({
      where: { uuid, userId },
      select: { id: true },
    });
    return own && { userProductId: own.id };
  }

  /** A duplicate name fails on the unique index (P2002). */
  async createSystemProduct(product: NewProduct): Promise<PublicProduct> {
    return prisma.systemProduct.create({ data: product, select: publicProductSelect });
  }

  /** A duplicate name among the user's products fails on the unique index (P2002). */
  async createUserProduct(userId: number, product: NewProduct): Promise<PublicProduct> {
    return prisma.userProduct.create({
      data: { ...product, userId },
      select: publicProductSelect,
    });
  }

  /** A product's variants and default, as stored; null if it doesn't exist. */
  async findVariants(
    uuid: string,
    source: 'SYSTEM' | 'CUSTOM',
  ): Promise<{ variants: Prisma.JsonValue; defaultVariant: string | null } | null> {
    const select = { variants: true, defaultVariant: true } as const;
    return source === 'SYSTEM'
      ? prisma.systemProduct.findUnique({ where: { uuid }, select })
      : prisma.userProduct.findUnique({ where: { uuid }, select });
  }

  /** Null if the product doesn't exist. A duplicate name fails with P2002. */
  async updateSystemProduct(uuid: string, changes: ProductChanges): Promise<PublicProduct | null> {
    return unlessGone(
      prisma.systemProduct.update({ where: { uuid }, data: changes, select: publicProductSelect }),
    );
  }

  /** Null if the product doesn't exist. A duplicate name fails with P2002. */
  async updateUserProduct(uuid: string, changes: ProductChanges): Promise<PublicProduct | null> {
    return unlessGone(
      prisma.userProduct.update({ where: { uuid }, data: changes, select: publicProductSelect }),
    );
  }

  /** False if the product didn't exist. */
  async deleteSystemProduct(uuid: string): Promise<boolean> {
    return (await prisma.systemProduct.deleteMany({ where: { uuid } })).count === 1;
  }

  /** False if the product didn't exist. */
  async deleteUserProduct(uuid: string): Promise<boolean> {
    return (await prisma.userProduct.deleteMany({ where: { uuid } })).count === 1;
  }
}

export const catalogRepository = new CatalogRepository();
