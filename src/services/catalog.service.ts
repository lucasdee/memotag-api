import {
  catalogRepository,
  type ProductSource,
  type PublicProduct,
} from '../repositories/catalog.repository';
import {
  Product,
  ProductCreateRequest,
  ProductUpdateRequest,
  ShoppingCategory,
  ShoppingCategoryRequest,
  ShoppingCategoryUpdateRequest,
} from '../dtos/catalog.dto';
import type { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { ConflictError, NotFoundError } from '../errors';
import { bodyValidationError } from '../utils/bodyValidationError';
import { normalizeName } from '../utils/name';
import { isPrismaError } from '../utils/prismaError';
import { requireGlobalRole } from './globalAdmin';

/** How many products a search returns when the caller doesn't say. */
export const PRODUCT_SEARCH_DEFAULT_LIMIT = 20;

const MOD_ONLY = 'Only MODs and admins can change the shopping categories and system products';
const CATEGORY_NOT_FOUND = 'Category not found';
const PRODUCT_NOT_FOUND = 'Product not found';

/** Categories and system products are the same for everyone, so global MODs and ADMINs manage them. */
const requireCatalogMod = (userId: number) =>
  requireGlobalRole(userId, Role.MOD, 'CATALOG_MOD_ONLY', MOD_ONLY);

/** Saves with `write`, reporting a name the unique index already holds as a ConflictError. */
const withUniqueName = async <T>(
  write: () => Promise<T>,
  code: 'CATEGORY_NAME_TAKEN' | 'PRODUCT_NAME_TAKEN',
  message: string,
): Promise<T> => {
  try {
    return await write();
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw new ConflictError(code, message);
    throw err;
  }
};

const CATEGORY_TAKEN = 'A category with this name already exists';
const PRODUCT_TAKEN = 'A product with this name already exists';

/** The same limit as the DTOs' `VariantLabel`; the default's column is VARCHAR(32). */
const MAX_VARIANT_LENGTH = 32;

/**
 * A product's variants as stored: each trimmed and in NFC, empty ones dropped, and duplicates
 * (ignoring case) merged into the first. Lengths are checked again, as `normalizeName` does.
 */
const normalizeVariants = (variants: string[]): string[] => {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const variant of variants.map((label) => label.normalize('NFC').trim())) {
    if (!variant || seen.has(variant.toLowerCase())) continue;
    if (variant.length > MAX_VARIANT_LENGTH) {
      throw bodyValidationError(
        'variants',
        `Please provide a variant that is at most ${MAX_VARIANT_LENGTH} characters long`,
      );
    }
    seen.add(variant.toLowerCase());
    normalized.push(variant);
  }
  return normalized;
};

/** The variant `wanted` names (ignoring case), spelled as in `variants`; null if none is. */
const variantNamed = (variants: string[], wanted: string | null): string | null => {
  const key = wanted?.normalize('NFC').trim().toLowerCase();
  return variants.find((variant) => variant.toLowerCase() === key) ?? null;
};

/** A default sent by the client, which must be one of the variants; null for none. */
const requireVariant = (variants: string[], wanted: string | null): string | null => {
  const variant = variantNamed(variants, wanted);
  if (wanted !== null && variant === null) {
    throw bodyValidationError(
      'defaultVariant',
      'Please provide a default variant that is one of the variants',
    );
  }
  return variant;
};

/** The variants column as read: null (none, or a product from before variants) as none. */
const variantsOf = (value: Prisma.JsonValue | undefined): string[] =>
  Array.isArray(value) ? (value as string[]) : [];

/**
 * A product's variants and default as clients see them. The default is only reported while it
 * is one of the variants: two PATCHes at once, one removing the variant and one making it the
 * default, could each pass their check against what the other hadn't written yet.
 */
const variantFields = (product: { variants: Prisma.JsonValue; defaultVariant: string | null }) => {
  const variants = variantsOf(product.variants);
  const { defaultVariant } = product;
  return {
    variants,
    defaultVariant:
      defaultVariant !== null && variants.includes(defaultVariant) ? defaultVariant : null,
  };
};

/**
 * The variants and default a PATCH stores. Each is checked against the other, so the one left
 * out is read as stored (`stored`): a default sent must be one of the variants, and a stored
 * default is removed once its variant is.
 */
const variantChanges = async (
  { variants: sentVariants, defaultVariant: sentDefault }: ProductUpdateRequest,
  stored: () => Promise<{ variants: Prisma.JsonValue; defaultVariant: string | null } | null>,
): Promise<{ variants?: string[]; defaultVariant?: string | null }> => {
  if (sentVariants === undefined && sentDefault === undefined) return {};
  let current = null;
  if (sentVariants === undefined || sentDefault === undefined) {
    current = await stored();
    // Deleted since its rights were checked: answered like any product that doesn't exist.
    if (!current) throw new NotFoundError('PRODUCT_NOT_FOUND', PRODUCT_NOT_FOUND);
  }
  const variants =
    sentVariants === undefined ? variantsOf(current?.variants) : normalizeVariants(sentVariants);
  return {
    variants: sentVariants && variants,
    defaultVariant:
      sentDefault === undefined
        ? variantNamed(variants, current?.defaultVariant ?? null)
        : requireVariant(variants, sentDefault),
  };
};

const toProduct = (product: PublicProduct, source: Product['source']): Product => ({
  uuid: product.uuid,
  name: product.name,
  categoryUuid: product.category?.uuid ?? null,
  unit: product.unit,
  ...variantFields(product),
  source,
});

/** The internal id of the category with this uuid; null for null. */
const categoryIdOf = async (categoryUuid: string | null): Promise<number | null> => {
  if (categoryUuid === null) return null;
  const id = await catalogRepository.findCategoryId(categoryUuid);
  if (id === null) throw new NotFoundError('CATEGORY_NOT_FOUND', CATEGORY_NOT_FOUND);
  return id;
};

class CatalogService {
  /** Every category, in the order MODs gave them. Any signed-in user may list them. */
  async listCategories(): Promise<ShoppingCategory[]> {
    return catalogRepository.listCategories();
  }

  /** Adds a category after all the others. */
  async createCategory(
    userId: number,
    { name, icon }: ShoppingCategoryRequest,
  ): Promise<ShoppingCategory> {
    await requireCatalogMod(userId);
    const normalized = normalizeName(name);
    return withUniqueName(
      () => catalogRepository.createCategory(normalized, icon),
      'CATEGORY_NAME_TAKEN',
      CATEGORY_TAKEN,
    );
  }

  /** Changes a category's name or icon; fields left out stay as they are. */
  async updateCategory(
    userId: number,
    uuid: string,
    { name, icon }: ShoppingCategoryUpdateRequest,
  ): Promise<ShoppingCategory> {
    await requireCatalogMod(userId);
    const changes = { name: name === undefined ? undefined : normalizeName(name), icon };
    const category = await withUniqueName(
      () => catalogRepository.updateCategory(uuid, changes),
      'CATEGORY_NAME_TAKEN',
      CATEGORY_TAKEN,
    );
    if (!category) throw new NotFoundError('CATEGORY_NOT_FOUND', CATEGORY_NOT_FOUND);
    return category;
  }

  /** Deletes a category. Its products stay, without a category. */
  async deleteCategory(userId: number, uuid: string): Promise<void> {
    await requireCatalogMod(userId);
    if (!(await catalogRepository.deleteCategory(uuid))) {
      throw new NotFoundError('CATEGORY_NOT_FOUND', CATEGORY_NOT_FOUND);
    }
  }

  /**
   * Puts the categories in the order of `uuids`, which must name each of them once. If one was
   * added or deleted since the caller loaded them, nothing changes (409), so the caller can
   * show the new list instead of silently placing a category it hasn't seen.
   */
  async reorderCategories(userId: number, uuids: string[]): Promise<ShoppingCategory[]> {
    await requireCatalogMod(userId);
    const lowered = uuids.map((uuid) => uuid.toLowerCase());
    if (new Set(lowered).size !== lowered.length) {
      throw bodyValidationError('uuids', 'Please list every category once');
    }
    const categories = await catalogRepository.reorderCategories(lowered);
    if (!categories) {
      throw new ConflictError(
        'CATEGORY_ORDER_CHANGED',
        'The categories were changed meanwhile; load them again to order them',
      );
    }
    return categories;
  }

  /** Products by name: the SYSTEM ones and the caller's own, or only one of them. */
  async searchProducts(
    userId: number,
    {
      search,
      source = 'all',
      limit = PRODUCT_SEARCH_DEFAULT_LIMIT,
      offset = 0,
    }: { search?: string; source?: ProductSource; limit?: number; offset?: number } = {},
  ): Promise<Product[]> {
    const rows = await catalogRepository.searchProducts(userId, { search, source, limit, offset });
    return rows.map((row) => ({ ...row, ...variantFields(row) }));
  }

  /** Adds a product for everyone (SYSTEM, global MODs and ADMINs only) or for the caller only. */
  async createProduct(
    userId: number,
    { name, categoryUuid, unit, variants, defaultVariant, source }: ProductCreateRequest,
  ): Promise<Product> {
    if (source === 'SYSTEM') await requireCatalogMod(userId);
    const normalizedVariants = normalizeVariants(variants ?? []);
    const fields = {
      name: normalizeName(name),
      categoryId: await categoryIdOf(categoryUuid ?? null),
      unit,
      variants: normalizedVariants,
      defaultVariant: requireVariant(normalizedVariants, defaultVariant ?? null),
    };
    const product = await withUniqueName(
      () =>
        source === 'SYSTEM'
          ? catalogRepository.createSystemProduct(fields)
          : catalogRepository.createUserProduct(userId, fields),
      'PRODUCT_NAME_TAKEN',
      PRODUCT_TAKEN,
    );
    return toProduct(product, source);
  }

  /**
   * Changes a product: a SYSTEM one for global MODs and ADMINs, a CUSTOM one for its owner. Other
   * users' products get the same 404 as products that don't exist, so their uuids can't be probed.
   */
  async updateProduct(
    userId: number,
    uuid: string,
    request: ProductUpdateRequest,
  ): Promise<Product> {
    const { name, categoryUuid, unit } = request;
    const source = await this.requireProductRights(userId, uuid);
    const changes = {
      name: name === undefined ? undefined : normalizeName(name),
      categoryId: categoryUuid === undefined ? undefined : await categoryIdOf(categoryUuid),
      unit,
      ...(await variantChanges(request, () => catalogRepository.findVariants(uuid, source))),
    };
    const product = await withUniqueName(
      () =>
        source === 'SYSTEM'
          ? catalogRepository.updateSystemProduct(uuid, changes)
          : catalogRepository.updateUserProduct(uuid, changes),
      'PRODUCT_NAME_TAKEN',
      PRODUCT_TAKEN,
    );
    if (!product) throw new NotFoundError('PRODUCT_NOT_FOUND', PRODUCT_NOT_FOUND);
    return toProduct(product, source);
  }

  /** Deletes a product, with the same rights as `updateProduct`. */
  async deleteProduct(userId: number, uuid: string): Promise<void> {
    const source = await this.requireProductRights(userId, uuid);
    const deleted =
      source === 'SYSTEM'
        ? await catalogRepository.deleteSystemProduct(uuid)
        : await catalogRepository.deleteUserProduct(uuid);
    if (!deleted) throw new NotFoundError('PRODUCT_NOT_FOUND', PRODUCT_NOT_FOUND);
  }

  /** Which catalog the product is in, once the caller may change it there. */
  private async requireProductRights(userId: number, uuid: string): Promise<Product['source']> {
    const owner = await catalogRepository.findProductOwner(uuid);
    if (!owner || (owner.source === 'CUSTOM' && owner.userId !== userId)) {
      throw new NotFoundError('PRODUCT_NOT_FOUND', PRODUCT_NOT_FOUND);
    }
    if (owner.source === 'SYSTEM') await requireCatalogMod(userId);
    return owner.source;
  }
}

export const catalogService = new CatalogService();
