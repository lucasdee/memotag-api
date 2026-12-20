import {
  shoppingListItemRepository,
  type ItemFields,
  type PublicItem,
} from '../repositories/shoppingListItem.repository';
import { catalogRepository } from '../repositories/catalog.repository';
import {
  ShoppingListItem,
  ShoppingListItemCreateRequest,
  ShoppingListItemUpdateRequest,
} from '../dtos/shoppingList.dto';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors';
import { bodyValidationError } from '../utils/bodyValidationError';
import { normalizeName, normalizeOptionalText } from '../utils/name';
import { canEdit } from './sharing';
import { shoppingListService } from './shoppingList.service';

/** The most items a list may have, so that reading one stays a small request. */
export const MAX_ITEMS_PER_LIST = 200;

const ITEM_NOT_FOUND = 'The shopping list has no such item';

const toItem = (item: PublicItem): ShoppingListItem => ({
  uuid: item.uuid,
  name: item.name,
  description: item.description,
  variant: item.variant,
  quantity: item.amount.toNumber(),
  unit: item.unit,
  unitPriceMinor: item.unitPriceMinor,
  categoryUuid: item.category?.uuid ?? null,
  productUuid: item.systemProduct?.uuid ?? item.userProduct?.uuid ?? null,
  source: item.systemProduct ? 'SYSTEM' : item.userProduct ? 'CUSTOM' : null,
  checked: item.checked,
  checkedAt: item.checkedAt,
  checkedByUuid: item.checkedBy?.uuid ?? null,
  checkedByUsername: item.checkedBy?.username ?? null,
  checkedByDisplayName: item.checkedBy?.displayName ?? null,
  createdAt: item.createdAt,
});

/** The internal id of the category with this uuid; null for null, undefined for undefined. */
const categoryIdOf = async (uuid: string | null | undefined) => {
  if (uuid === undefined || uuid === null) return uuid;
  const id = await catalogRepository.findCategoryId(uuid);
  if (id === null) throw new NotFoundError('CATEGORY_NOT_FOUND', 'Category not found');
  return id;
};

/**
 * A quantity as stored, in a DECIMAL(6,2). tsoa checked its range but can't limit its decimals,
 * and the column would round 1.005 silently, so more than 2 are refused. The tolerance lets
 * through what binary floats can't write exactly: 0.29 * 100 is 28.999999999999996.
 */
const normalizeQuantity = (quantity: number | undefined): number | undefined => {
  if (quantity === undefined) return undefined;
  const hundredths = Math.round(quantity * 100);
  if (Math.abs(quantity * 100 - hundredths) > 1e-6) {
    throw bodyValidationError('quantity', 'Please provide a quantity with at most 2 decimals');
  }
  return hundredths / 100;
};

/** An item's fields as stored: names trimmed and in NFC, empty optional texts as none. */
const normalizeFields = async (changes: ShoppingListItemUpdateRequest): Promise<ItemFields> => ({
  name: changes.name === undefined ? undefined : normalizeName(changes.name),
  description: normalizeOptionalText(changes.description, 'description', 256),
  variant: normalizeOptionalText(changes.variant, 'variant', 32),
  amount: normalizeQuantity(changes.quantity),
  unit: changes.unit,
  unitPriceMinor: changes.unitPriceMinor,
  categoryId: await categoryIdOf(changes.categoryUuid),
});

class ShoppingListItemService {
  /** The caller's access to a list, once their role lets them change its items. */
  private async requireEditor(listUuid: string, userId: number) {
    const access = await shoppingListService.requireAccess(listUuid, userId);
    if (!canEdit(access)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_EDIT_FORBIDDEN',
        "Only the shopping list's author, ADMINs and MODs can edit it",
      );
    }
    return access;
  }

  /** A list's items, oldest first. Anyone with access to the list may see them. */
  async listItems(listUuid: string, userId: number): Promise<ShoppingListItem[]> {
    const access = await shoppingListService.requireAccess(listUuid, userId);
    return (await shoppingListItemRepository.listItems(access.id)).map(toItem);
  }

  /**
   * Adds an item, which the list's author, ADMINs and MODs may. `productUuid` links it to a SYSTEM
   * product or one of the caller's own; another user's is answered like one that doesn't exist.
   */
  async addItem(
    listUuid: string,
    request: ShoppingListItemCreateRequest,
    userId: number,
  ): Promise<ShoppingListItem> {
    const access = await this.requireEditor(listUuid, userId);
    const fields = await normalizeFields(request);
    const product = request.productUuid
      ? await catalogRepository.findProductRef(request.productUuid, userId)
      : null;
    if (request.productUuid && !product) {
      throw new NotFoundError('PRODUCT_NOT_FOUND', 'Product not found');
    }
    // shortcut: counted before the insert, so adds at the same moment can pass the limit by a
    // few; settle it in a transaction if that ever matters.
    if ((await shoppingListItemRepository.countItems(access.id)) >= MAX_ITEMS_PER_LIST) {
      throw new ConflictError(
        'SHOPPING_LIST_FULL',
        `A shopping list can have at most ${MAX_ITEMS_PER_LIST} items`,
      );
    }
    return toItem(
      await shoppingListItemRepository.createItem(
        access.id,
        { ...fields, name: fields.name! },
        product,
        userId,
      ),
    );
  }

  /** Changes an item, with the same rights as adding one. The last change wins. */
  async updateItem(
    listUuid: string,
    itemUuid: string,
    changes: ShoppingListItemUpdateRequest,
    userId: number,
  ): Promise<ShoppingListItem> {
    const access = await this.requireEditor(listUuid, userId);
    const item = await shoppingListItemRepository.updateItem(
      access.id,
      itemUuid,
      await normalizeFields(changes),
      userId,
    );
    if (!item) throw new NotFoundError('SHOPPING_LIST_ITEM_NOT_FOUND', ITEM_NOT_FOUND);
    return toItem(item);
  }

  /** Checks or unchecks an item. Anyone with access to the list may: that's shopping. */
  async setChecked(
    listUuid: string,
    itemUuid: string,
    checked: boolean,
    userId: number,
  ): Promise<ShoppingListItem> {
    const access = await shoppingListService.requireAccess(listUuid, userId);
    const item = await shoppingListItemRepository.setChecked(access.id, itemUuid, checked, userId);
    if (!item) throw new NotFoundError('SHOPPING_LIST_ITEM_NOT_FOUND', ITEM_NOT_FOUND);
    return toItem(item);
  }

  /** Deletes an item, with the same rights as adding one. */
  async deleteItem(listUuid: string, itemUuid: string, userId: number): Promise<void> {
    const access = await this.requireEditor(listUuid, userId);
    if (!(await shoppingListItemRepository.deleteItem(access.id, itemUuid))) {
      throw new NotFoundError('SHOPPING_LIST_ITEM_NOT_FOUND', ITEM_NOT_FOUND);
    }
  }
}

export const shoppingListItemService = new ShoppingListItemService();
