import {
  catalogRepository,
  type ProductRow,
  type ProductSource,
  type PublicProduct,
} from '../repositories/catalog.repository';
import {
  Product,
  ProductCreateRequest,
  ProductUpdateRequest,
  ShoppingCategory,
} from '../dtos/catalog.dto';
import { Role } from '../generated/prisma/enums';
import { ConflictError, NotFoundError } from '../errors';
import { bodyValidationError } from '../utils/bodyValidationError';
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

/** The same limit as the DTOs' `name`; the columns are VARCHAR(64). */
const MAX_NAME_LENGTH = 64;

/**
 * A category's or product's name, trimmed and in NFC, so names that look alike are stored alike
 * and the unique indexes catch them. The DTO checked the name as sent, so its length is checked
 * again: trimming can empty it, and NFC lengthens a few characters (U+FB2C becomes three).
 * Throws the same 422 ValidateError, with the same messages, that tsoa raises for the DTO.
 */
const normalizeName = (name: string): string => {
  const normalized = name.normalize('NFC').trim();
  if (!normalized) {
    throw bodyValidationError('name', 'Please provide a name that is at least 1 character long');
  }
  if (normalized.length > MAX_NAME_LENGTH) {
    throw bodyValidationError(
      'name',
      `Please provide a name that is at most ${MAX_NAME_LENGTH} characters long`,
    );
  }
  return normalized;
};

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

const toProduct = (product: PublicProduct, source: Product['source']): Product => ({
  uuid: product.uuid,
  name: product.name,
  categoryUuid: product.category?.uuid ?? null,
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
  async createCategory(userId: number, name: string): Promise<ShoppingCategory> {
    await requireCatalogMod(userId);
    const normalized = normalizeName(name);
    return withUniqueName(
      () => catalogRepository.createCategory(normalized),
      'CATEGORY_NAME_TAKEN',
      CATEGORY_TAKEN,
    );
  }

  async renameCategory(userId: number, uuid: string, name: string): Promise<ShoppingCategory> {
    await requireCatalogMod(userId);
    const normalized = normalizeName(name);
    const category = await withUniqueName(
      () => catalogRepository.renameCategory(uuid, normalized),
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
  ): Promise<ProductRow[]> {
    return catalogRepository.searchProducts(userId, { search, source, limit, offset });
  }

  /** Adds a product for everyone (SYSTEM, global MODs and ADMINs only) or for the caller only. */
  async createProduct(
    userId: number,
    { name, categoryUuid, source }: ProductCreateRequest,
  ): Promise<Product> {
    if (source === 'SYSTEM') await requireCatalogMod(userId);
    const normalized = normalizeName(name);
    const categoryId = await categoryIdOf(categoryUuid ?? null);
    const product = await withUniqueName(
      () =>
        source === 'SYSTEM'
          ? catalogRepository.createSystemProduct(normalized, categoryId)
          : catalogRepository.createUserProduct(userId, normalized, categoryId),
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
    { name, categoryUuid }: ProductUpdateRequest,
  ): Promise<Product> {
    const source = await this.requireProductRights(userId, uuid);
    const changes = {
      name: name === undefined ? undefined : normalizeName(name),
      categoryId: categoryUuid === undefined ? undefined : await categoryIdOf(categoryUuid),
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
