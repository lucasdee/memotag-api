import { prisma } from '../config/db';
import { Prisma } from '../generated/prisma/client';
import { userSummarySelect } from './user.repository';
import type {
  ShoppingListItemGetPayload,
  ShoppingListItemSelect,
} from '../generated/prisma/models';

/** Allowlist of item fields returned to API clients; related rows by uuid, users as summaries. */
export const publicItemSelect = {
  uuid: true,
  name: true,
  description: true,
  quantity: true,
  priceMinor: true,
  checked: true,
  checkedAt: true,
  createdAt: true,
  category: { select: { uuid: true } },
  systemProduct: { select: { uuid: true } },
  userProduct: { select: { uuid: true } },
  checkedBy: { select: userSummarySelect },
} satisfies ShoppingListItemSelect;

export type PublicItem = ShoppingListItemGetPayload<{ select: typeof publicItemSelect }>;

/** Fields of an item to set. Undefined ones stay as they are; null removes an optional one. */
export type ItemFields = {
  name?: string;
  description?: string | null;
  quantity?: string | null;
  priceMinor?: number | null;
  categoryId?: number | null;
};

/** The product a new item was picked from, by internal id. */
export type ProductRef = { systemProductId: number } | { userProductId: number };

/** How many items a list has, and how many of them are checked. */
export type ItemCounts = { itemCount: number; checkedCount: number };

class ShoppingListItemRepository {
  /** The list's items, oldest first. */
  async listItems(listId: number): Promise<PublicItem[]> {
    return prisma.shoppingListItem.findMany({
      where: { listId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: publicItemSelect,
    });
  }

  async countItems(listId: number): Promise<number> {
    return prisma.shoppingListItem.count({ where: { listId } });
  }

  async createItem(
    listId: number,
    fields: ItemFields & { name: string },
    product: ProductRef | null,
    createdById: number,
  ): Promise<PublicItem> {
    return prisma.shoppingListItem.create({
      data: { listId, ...fields, ...product, createdById, updatedById: createdById },
      select: publicItemSelect,
    });
  }

  /**
   * Changes an item of the list; null if the list has no item with this uuid. Another list's item
   * is never changed: the list is part of the condition.
   */
  async updateItem(
    listId: number,
    itemUuid: string,
    fields: ItemFields,
    updatedById: number,
  ): Promise<PublicItem | null> {
    const { count } = await prisma.shoppingListItem.updateMany({
      where: { uuid: itemUuid, listId },
      data: { ...fields, updatedById },
    });
    if (count === 0) return null;
    return prisma.shoppingListItem.findFirst({
      where: { uuid: itemUuid, listId },
      select: publicItemSelect,
    });
  }

  /**
   * Checks or unchecks an item of the list and returns it; null if the list has no such item. Only
   * an item in the other state changes, so checking one twice keeps who checked it first, and two
   * people checking it at once don't undo each other.
   */
  async setChecked(
    listId: number,
    itemUuid: string,
    checked: boolean,
    userId: number,
  ): Promise<PublicItem | null> {
    await prisma.shoppingListItem.updateMany({
      where: { uuid: itemUuid, listId, checked: !checked },
      data: checked
        ? { checked, checkedAt: new Date(), checkedById: userId }
        : { checked, checkedAt: null, checkedById: null },
    });
    return prisma.shoppingListItem.findFirst({
      where: { uuid: itemUuid, listId },
      select: publicItemSelect,
    });
  }

  /** Deletes an item of the list; false if the list had no such item. */
  async deleteItem(listId: number, itemUuid: string): Promise<boolean> {
    const { count } = await prisma.shoppingListItem.deleteMany({
      where: { uuid: itemUuid, listId },
    });
    return count === 1;
  }

  /**
   * The item counts of the lists with these uuids, in one query. Prisma can count a relation only
   * once per query, so a raw query counts all items and the checked ones together.
   */
  async countsByList(listUuids: string[]): Promise<Map<string, ItemCounts>> {
    if (listUuids.length === 0) return new Map();
    const rows = await prisma.$queryRaw<
      { uuid: string; itemCount: bigint; checkedCount: bigint }[]
    >`
      SELECT l.uuid, COUNT(i.id) AS itemCount, COUNT(CASE WHEN i.checked THEN 1 END) AS checkedCount
      FROM shopping_lists l LEFT JOIN shopping_list_items i ON i.listId = l.id
      WHERE l.uuid IN (${Prisma.join(listUuids)})
      GROUP BY l.uuid`;
    return new Map(
      rows.map(({ uuid, itemCount, checkedCount }) => [
        uuid,
        { itemCount: Number(itemCount), checkedCount: Number(checkedCount) },
      ]),
    );
  }
}

export const shoppingListItemRepository = new ShoppingListItemRepository();
