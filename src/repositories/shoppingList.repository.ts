import { randomUUID } from 'crypto';
import { prisma } from '../config/db';
import { Role } from '../generated/prisma/enums';
import { userSummarySelect } from './user.repository';
import { connectTags, ensureTags } from './tags';
import { escapeLike } from '../utils/like';
import type { ListPosition } from '../utils/listCursor';
import { retryOnWriteConflict } from '../utils/retryOnWriteConflict';
import type {
  ShoppingListGetPayload,
  ShoppingListOnUserGetPayload,
  ShoppingListOnUserSelect,
  ShoppingListOnUserWhereInput,
  ShoppingListSelect,
} from '../generated/prisma/models';

// Shopping lists work like memos (memo.repository.ts): read newest first from the index of the
// user's assignments, version-checked edits, and tags created as needed. See there for the why.

/** Allowlists of list fields returned to API clients; related rows by uuid only. */
export const publicListSelect = {
  uuid: true,
  title: true,
  description: true,
  currency: true,
  createdAt: true,
  updatedAt: true,
  version: true,
  author: { select: userSummarySelect },
  updatedBy: { select: userSummarySelect },
  tags: { select: { tag: { select: { name: true } } } },
} satisfies ShoppingListSelect;

export const publicListOnUserSelect = {
  role: true,
  assignedAt: true,
  list: { select: { uuid: true } },
  user: { select: { uuid: true } },
  assignedBy: { select: { uuid: true } },
} satisfies ShoppingListOnUserSelect;

export const publicListOnUserWithListSelect = {
  ...publicListOnUserSelect,
  list: { select: publicListSelect },
} satisfies ShoppingListOnUserSelect;

/** A list's assignee and who assigned them, with only what other users may see of them. */
export const publicListAssignmentSelect = {
  role: true,
  assignedAt: true,
  user: { select: userSummarySelect },
  assignedBy: { select: userSummarySelect },
} satisfies ShoppingListOnUserSelect;

export type PublicList = ShoppingListGetPayload<{ select: typeof publicListSelect }>;
export type PublicListOnUser = ShoppingListOnUserGetPayload<{
  select: typeof publicListOnUserSelect;
}>;
export type PublicListOnUserWithList = ShoppingListOnUserGetPayload<{
  select: typeof publicListOnUserWithListSelect;
}>;
export type PublicListAssignment = ShoppingListOnUserGetPayload<{
  select: typeof publicListAssignmentSelect;
}>;

/** What an overview shows of a list: not its description. */
export type ListSummary = { uuid: string; title: string; itemCount: number; checkedCount: number };

/** A list's internal id, its author's id and the given user's role on it, if they have one. */
type ListAccess = { id: number; authorId: number; users: { role: Role }[] };

/** An assignment as permission checks need it, with internal ids. */
export type ListAssignmentAccess = { userId: number; assignedById: number; role: Role };

/** Fields of a list to change. Undefined ones are left as they are. */
type ListChanges = { title?: string; description?: string; tagNames?: string[] };

/**
 * Restricts the lists to those carrying the given tags, `all` of them or `any` one, and with
 * `q`, to those whose title, or an item's name, contains it. Tag names must already be normalized.
 */
type ListFilter = { tags: string[]; match: 'all' | 'any'; q?: string };

/** A tag on the user's lists, with how many of them carry it. */
type UserTagCount = { name: string; _count: { shoppingLists: number } };

/** Which part of the lists to return: at most `take`, starting after `after`. */
type ListPage = { take?: number; after?: ListPosition };

const tagWhere = (filter?: ListFilter): ShoppingListOnUserWhereInput => {
  if (!filter || filter.tags.length === 0) return {};
  if (filter.match === 'any') {
    return { list: { tags: { some: { tag: { name: { in: filter.tags } } } } } };
  }
  return { list: { AND: filter.tags.map((name) => ({ tags: { some: { tag: { name } } } })) } };
};

/**
 * Lists whose title or an item's name contains `q`, ignoring case and accents (both tables are
 * utf8mb4_unicode_ci).
 */
const textWhere = (filter?: ListFilter): ShoppingListOnUserWhereInput => {
  if (!filter?.q) return {};
  const contains = escapeLike(filter.q);
  return {
    list: { OR: [{ title: { contains } }, { items: { some: { name: { contains } } } }] },
  };
};

/** Lists after the position, newest first, compared on the assignment's copies of it. */
const afterWhere = (after?: ListPosition): ShoppingListOnUserWhereInput => {
  if (!after) return {};
  const { createdAt, uuid } = after;
  return {
    OR: [
      { listCreatedAt: { lt: createdAt } },
      { listCreatedAt: createdAt, listUuid: { lt: uuid } },
    ],
  };
};

class ShoppingListRepository {
  /**
   * The user's lists, newest first (by creation time, then uuid), optionally filtered, and paged,
   * read from the (userId, listCreatedAt, listUuid) index of their assignments.
   */
  async listUserLists(
    userId: number,
    filter?: ListFilter,
    page: ListPage = {},
  ): Promise<PublicListOnUserWithList[]> {
    return prisma.shoppingListOnUser.findMany({
      // AND, not a spread: the conditions are on `list`, and one would replace the other.
      where: { userId, AND: [tagWhere(filter), textWhere(filter), afterWhere(page.after)] },
      orderBy: [{ listCreatedAt: 'desc' }, { listUuid: 'desc' }],
      take: page.take,
      select: publicListOnUserWithListSelect,
    });
  }

  /** How many lists the user is assigned to, their own included. */
  async countUserLists(userId: number): Promise<number> {
    return prisma.shoppingListOnUser.count({ where: { userId } });
  }

  /**
   * The `take` lists of the user that changed last, by anyone, last changed first. Adding, editing
   * or checking an item counts as a change of its list here, though it leaves the list's own
   * `updatedAt`, so the list someone is shopping from comes first. Deleting an item doesn't: nothing
   * records when. A raw query, as Prisma can't order by the newest of a relation's dates.
   * shortcut: reads every item of the user's lists; keep the date of the last change on the
   * assignments and index it once someone has many thousands.
   */
  async listRecentlyChangedLists(userId: number, take: number): Promise<ListSummary[]> {
    const rows = await prisma.$queryRaw<
      { uuid: string; title: string; itemCount: bigint; checkedCount: bigint }[]
    >`
      SELECT l.uuid, l.title, COUNT(i.id) AS itemCount,
        COUNT(CASE WHEN i.checked THEN 1 END) AS checkedCount
      FROM shopping_lists_on_users su
        JOIN shopping_lists l ON l.id = su.listId
        LEFT JOIN shopping_list_items i ON i.listId = l.id
      WHERE su.userId = ${userId}
      GROUP BY l.id
      ORDER BY GREATEST(l.updatedAt, COALESCE(MAX(i.updatedAt), l.updatedAt)) DESC, l.uuid DESC
      LIMIT ${take}`;
    return rows.map((row) => ({
      ...row,
      itemCount: Number(row.itemCount),
      checkedCount: Number(row.checkedCount),
    }));
  }

  /** Tags on lists the user is assigned to, counting only those lists. */
  async listUserTags(userId: number): Promise<UserTagCount[]> {
    const onUsersLists = { list: { users: { some: { userId } } } };
    return prisma.tag.findMany({
      where: { shoppingLists: { some: onUsersLists } },
      select: {
        name: true,
        _count: { select: { shoppingLists: { where: onUsersLists } } },
      },
    });
  }

  /** For permission checks only. The result contains the list's internal id. */
  async findListAccess(listUuid: string, userId: number): Promise<ListAccess | null> {
    return prisma.shoppingList.findUnique({
      where: { uuid: listUuid },
      select: { id: true, authorId: true, users: { where: { userId }, select: { role: true } } },
    });
  }

  /** Everyone the list is assigned to, in no particular order. */
  async listAssignments(listId: number): Promise<PublicListAssignment[]> {
    return prisma.shoppingListOnUser.findMany({
      where: { listId },
      select: publicListAssignmentSelect,
    });
  }

  /**
   * For permission checks only: the assignment of the user with this uuid (in either case) to
   * the list, or null if they are not assigned. The result contains internal ids.
   */
  async findAssignment(listId: number, userUuid: string): Promise<ListAssignmentAccess | null> {
    return prisma.shoppingListOnUser.findFirst({
      where: { listId, user: { uuid: userUuid.toLowerCase() } },
      select: { userId: true, assignedById: true, role: true },
    });
  }

  /** Removes the user's assignment to the list; returns how many were removed, 0 or 1. */
  async removeAssignment(listId: number, userId: number): Promise<number> {
    const { count } = await prisma.shoppingListOnUser.deleteMany({ where: { listId, userId } });
    return count;
  }

  /** The user's assignment to the list, with the list, or null if they are not assigned. */
  async findUserList(listUuid: string, userId: number): Promise<PublicListOnUserWithList | null> {
    return prisma.shoppingListOnUser.findFirst({
      where: { userId, list: { uuid: listUuid } },
      select: publicListOnUserWithListSelect,
    });
  }

  /**
   * `tagNames` must already be normalized. The uuid and creation time are set here, not left to
   * the defaults, because the author's assignment keeps copies of them. Run again when MySQL
   * rolls it back as a deadlock, like `MemoRepository.createMemo`.
   */
  async createList(
    title: string,
    description: string,
    createdById: number,
    tagNames: string[] = [],
    currency?: string,
  ): Promise<PublicList> {
    await ensureTags(tagNames);
    const uuid = randomUUID();
    const createdAt = new Date();
    return retryOnWriteConflict(() =>
      prisma.shoppingList.create({
        data: {
          uuid,
          title,
          description,
          currency,
          authorId: createdById,
          createdAt,
          updatedAt: createdAt,
          users: {
            create: {
              userId: createdById,
              assignedById: createdById,
              role: Role.ADMIN,
              listCreatedAt: createdAt,
              listUuid: uuid,
            },
          },
          tags: { create: connectTags(tagNames) },
        },
        select: publicListSelect,
      }),
    );
  }

  /**
   * Changes a list's title, description or tags, raises its version and records its last
   * editor, like `MemoRepository.updateMemo`: with `expectedVersion`, only while the list still
   * has that version (null otherwise, or when it was deleted), checked by the conditional update
   * itself. With no changes at all, the list is only read.
   */
  async updateList(
    listId: number,
    { title, description, tagNames }: ListChanges,
    updatedById: number,
    expectedVersion?: number,
  ): Promise<PublicList | null> {
    const version = expectedVersion === undefined ? {} : { version: expectedVersion };
    if (title === undefined && description === undefined && tagNames === undefined) {
      return prisma.shoppingList.findFirst({
        where: { id: listId, ...version },
        select: publicListSelect,
      });
    }
    return retryOnWriteConflict(() =>
      prisma.$transaction(async (tx) => {
        const { count } = await tx.shoppingList.updateMany({
          where: { id: listId, ...version },
          data: { title, description, updatedById, version: { increment: 1 } },
        });
        if (count === 0) return null;
        if (tagNames) {
          await ensureTags(tagNames, tx);
          await tx.shoppingList.update({
            where: { id: listId },
            data: { tags: { deleteMany: {}, create: connectTags(tagNames) } },
            select: { id: true },
          });
        }
        return tx.shoppingList.findUniqueOrThrow({
          where: { id: listId },
          select: publicListSelect,
        });
      }),
    );
  }

  /**
   * Sets a list's currency and records who did, without raising its version; null, changing
   * nothing, while one of its items has a price (unless the list already has this currency), or
   * once the list is gone. The condition is part of the update, so it is checked in one statement.
   * shortcut: an item priced at the same moment can slip past it; lock the list row in a
   * transaction if that ever matters.
   */
  async setCurrency(
    listId: number,
    currency: string,
    updatedById: number,
  ): Promise<PublicList | null> {
    const { count } = await prisma.shoppingList.updateMany({
      where: {
        id: listId,
        OR: [{ currency }, { items: { none: { unitPriceMinor: { not: null } } } }],
      },
      data: { currency, updatedById },
    });
    if (count === 0) return null;
    return prisma.shoppingList.findUnique({ where: { id: listId }, select: publicListSelect });
  }

  /** Deletes a list; the foreign keys cascade to its assignments and tag links. */
  async deleteList(listId: number): Promise<void> {
    await prisma.shoppingList.delete({ where: { id: listId }, select: { id: true } });
  }

  /**
   * Assigns the list to the user, with copies of its creation time and uuid. Returns null if the
   * list no longer exists. A second assignment fails on the primary key (P2002).
   */
  async assignListToUser(
    listId: number,
    userId: number,
    assignedById: number,
    role: Role,
  ): Promise<PublicListOnUser | null> {
    const list = await prisma.shoppingList.findUnique({
      where: { id: listId },
      select: { createdAt: true, uuid: true },
    });
    if (!list) return null;
    return prisma.shoppingListOnUser.create({
      data: {
        listId,
        userId,
        assignedById,
        role,
        listCreatedAt: list.createdAt,
        listUuid: list.uuid,
      },
      select: publicListOnUserSelect,
    });
  }
}

export const shoppingListRepository = new ShoppingListRepository();
