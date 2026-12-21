import {
  shoppingListRepository,
  type PublicList,
  type PublicListAssignment,
  type PublicListOnUser,
  type PublicListOnUserWithList,
} from '../repositories/shoppingList.repository';
import { userRepository } from '../repositories/user.repository';
import {
  shoppingListItemRepository,
  type ItemCounts,
} from '../repositories/shoppingListItem.repository';
import {
  ShoppingList,
  ShoppingListAssignment,
  ShoppingListOnUser,
  ShoppingListPage,
  ShoppingListTagCount,
} from '../dtos/shoppingList.dto';
import { Overview } from '../dtos/user.dto';
import { Role } from '../generated/prisma/enums';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors';
import { isPrismaError } from '../utils/prismaError';
import { decodeListCursor, encodeListCursor } from '../utils/listCursor';
import { requireKnownCurrency } from '../utils/currency';
import { normalizeTags } from '../utils/tags';
import { canAssign, canDelete, canEdit, canGiveRole, canRemoveAssignment } from './sharing';

const NO_ITEMS: ItemCounts = { itemCount: 0, checkedCount: 0, totalMinor: null };

/** Whether a list is done: it has items, and all are checked. */
const isCompleted = ({ itemCount, checkedCount }: Pick<ItemCounts, 'itemCount' | 'checkedCount'>) =>
  itemCount > 0 && checkedCount === itemCount;

/** A list with its item counts and total. */
const toList = (
  list: PublicList,
  { itemCount, checkedCount, totalMinor }: ItemCounts,
): ShoppingList => ({
  uuid: list.uuid,
  title: list.title,
  description: list.description,
  currency: list.currency,
  authorUuid: list.author.uuid,
  authorUsername: list.author.username,
  authorDisplayName: list.author.displayName,
  createdAt: list.createdAt,
  updatedAt: list.updatedAt,
  updatedByUuid: list.updatedBy?.uuid ?? null,
  updatedByUsername: list.updatedBy?.username ?? null,
  updatedByDisplayName: list.updatedBy?.displayName ?? null,
  version: list.version,
  tags: list.tags.map((t) => t.tag.name).sort(),
  itemCount,
  checkedCount,
  completed: isCompleted({ itemCount, checkedCount }),
  totalMinor,
});

/** The item counts of one list. */
const countsOf = async (listUuid: string): Promise<ItemCounts> =>
  (await shoppingListItemRepository.countsByList([listUuid])).get(listUuid) ?? NO_ITEMS;

const toListOnUser = (link: PublicListOnUser): ShoppingListOnUser => ({
  listUuid: link.list.uuid,
  userUuid: link.user.uuid,
  assignedByUuid: link.assignedBy.uuid,
  assignedAt: link.assignedAt,
  role: link.role,
});

const toListOnUserWithList = (
  link: PublicListOnUserWithList,
  counts: ItemCounts,
): ShoppingListOnUser => ({
  ...toListOnUser(link),
  list: toList(link.list, counts),
});

const toAssignment = (link: PublicListAssignment): ShoppingListAssignment => ({
  userUuid: link.user.uuid,
  username: link.user.username,
  displayName: link.user.displayName,
  role: link.role,
  assignedAt: link.assignedAt,
  assignedByUuid: link.assignedBy.uuid,
  assignedByUsername: link.assignedBy.username,
  assignedByDisplayName: link.assignedBy.displayName,
});

/** Oldest assignment first, which puts the author first; ties by username. */
const byAssignedAt = (a: ShoppingListAssignment, b: ShoppingListAssignment) =>
  a.assignedAt.getTime() - b.assignedAt.getTime() || a.username.localeCompare(b.username);

/** How many lists a page has when the caller doesn't say. */
export const LIST_PAGE_DEFAULT_LIMIT = 20;

type ListParams = {
  tags?: string[];
  match?: 'all' | 'any';
  q?: string;
  limit?: number;
  cursor?: string;
};

const NO_ACCESS = 'Shopping list not found or you do not have access to it';
const NOT_ASSIGNED = 'The user is not assigned to the shopping list';

/** What the caller may do with a list: its internal id, its author's id, their role, authorship. */
type CallerAccess = { id: number; authorId: number; role?: Role; isAuthor: boolean };

class ShoppingListService {
  /**
   * The caller's access to a list. Callers who are neither assigned to it nor its author get the
   * same answer as for a missing list, so the API doesn't reveal which list uuids exist. The item
   * service checks access with it too.
   */
  async requireAccess(listUuid: string, userId: number): Promise<CallerAccess> {
    const list = await shoppingListRepository.findListAccess(listUuid, userId);
    const role = list?.users[0]?.role;
    const isAuthor = list?.authorId === userId;
    if (!list || (!role && !isAuthor)) {
      throw new ForbiddenError('SHOPPING_LIST_NO_ACCESS', NO_ACCESS);
    }
    return { id: list.id, authorId: list.authorId, role, isAuthor };
  }

  /** The caller's assignment to a list, with the list. */
  async getList(listUuid: string, userId: number): Promise<ShoppingListOnUser> {
    const link = await shoppingListRepository.findUserList(listUuid, userId);
    if (!link) throw new ForbiddenError('SHOPPING_LIST_NO_ACCESS', NO_ACCESS);
    return toListOnUserWithList(link, await countsOf(listUuid));
  }

  /** Everyone a list is assigned to, oldest assignment first. Anyone with access may see this. */
  async listAssignments(listUuid: string, userId: number): Promise<ShoppingListAssignment[]> {
    const access = await this.requireAccess(listUuid, userId);
    const links = await shoppingListRepository.listAssignments(access.id);
    return links.map(toAssignment).sort(byAssignedAt);
  }

  /**
   * Removes a user's assignment to a list; see `canRemoveAssignment` for who may. The author's
   * can't be removed. Access is checked before the user is looked up, so callers without it
   * learn nothing about who the list is shared with.
   */
  async removeAssignment(listUuid: string, userUuid: string, callerId: number): Promise<void> {
    const access = await this.requireAccess(listUuid, callerId);

    const target = await shoppingListRepository.findAssignment(access.id, userUuid);
    if (!target) throw new NotFoundError('SHOPPING_LIST_NOT_ASSIGNED', NOT_ASSIGNED);
    // The author keeps their assignment, so the list always stays in their lists.
    if (target.userId === access.authorId) {
      throw new ForbiddenError(
        'SHOPPING_LIST_AUTHOR_NOT_REMOVABLE',
        "The shopping list's author can't be removed from it",
      );
    }
    if (!canRemoveAssignment(access, callerId, target)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN',
        "Only the shopping list's ADMINs, its MODs (for USERs) and whoever assigned the user, with a role at least as high, can remove this assignment",
      );
    }

    if ((await shoppingListRepository.removeAssignment(access.id, target.userId)) === 0) {
      throw new NotFoundError('SHOPPING_LIST_NOT_ASSIGNED', NOT_ASSIGNED);
    }
  }

  /**
   * Changes a list's title, description or tags. With `expectedVersion`, only while the list
   * still has that version (else 409); without it, the last edit wins. Access is checked first,
   * so a stale version on a list the caller can't see still gets the same 403.
   */
  async updateList(
    listUuid: string,
    changes: { title?: string; description?: string; tags?: string[]; expectedVersion?: number },
    userId: number,
  ): Promise<ShoppingList> {
    const access = await this.requireAccess(listUuid, userId);
    if (!canEdit(access)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_EDIT_FORBIDDEN',
        "Only the shopping list's author, ADMINs and MODs can edit it",
      );
    }

    const { title, description, tags, expectedVersion } = changes;
    const list = await shoppingListRepository.updateList(
      access.id,
      {
        title,
        description,
        // Undefined keeps the tags, while an empty list removes them all.
        tagNames: tags === undefined ? undefined : normalizeTags(tags),
      },
      userId,
      expectedVersion,
    );
    if (!list) {
      // Without a version to compare, nothing matched only because the list was deleted.
      if (expectedVersion === undefined) {
        throw new ForbiddenError('SHOPPING_LIST_NO_ACCESS', NO_ACCESS);
      }
      throw new ConflictError(
        'SHOPPING_LIST_CHANGED',
        'This shopping list was changed since you started editing it',
      );
    }
    return toList(list, await countsOf(listUuid));
  }

  /**
   * One page of the user's lists, newest first, filtered by tags (`all` of them by default, or
   * `any`) and by `q` in the title or an item's name. `cursor` is the previous page's
   * `nextCursor`.
   */
  async listUserLists(
    userId: number,
    { tags, match = 'all', q, limit = LIST_PAGE_DEFAULT_LIMIT, cursor }: ListParams = {},
  ): Promise<ShoppingListPage> {
    const after = cursor === undefined ? undefined : decodeListCursor(cursor);
    // One more than asked for tells whether another page follows, without a second query.
    const links = await shoppingListRepository.listUserLists(
      userId,
      { tags: normalizeTags(tags), match, q },
      { take: limit + 1, after },
    );
    const items = links.slice(0, limit);
    const last = items.at(-1);
    const counts = await shoppingListItemRepository.countsByList(items.map((i) => i.list.uuid));
    return {
      items: items.map((item) =>
        toListOnUserWithList(item, counts.get(item.list.uuid) ?? NO_ITEMS),
      ),
      nextCursor: links.length > limit && last ? encodeListCursor(last.list) : null,
    };
  }

  /** How many lists the user has, and the `take` that changed last. */
  async getUserOverview(
    userId: number,
    take: number,
  ): Promise<Pick<Overview, 'shoppingListCount' | 'recentShoppingLists'>> {
    const [shoppingListCount, lists] = await Promise.all([
      shoppingListRepository.countUserLists(userId),
      shoppingListRepository.listRecentlyChangedLists(userId, take),
    ]);
    return {
      shoppingListCount,
      recentShoppingLists: lists.map((list) => ({ ...list, completed: isCompleted(list) })),
    };
  }

  async listUserTags(userId: number): Promise<ShoppingListTagCount[]> {
    const tags = await shoppingListRepository.listUserTags(userId);
    return tags
      .map((tag) => ({ name: tag.name, listCount: tag._count.shoppingLists }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Creates a list in its author's default currency. */
  async createList(
    { title, description = '', tags }: { title: string; description?: string; tags?: string[] },
    createdById: number,
  ): Promise<ShoppingList> {
    const author = await userRepository.findById(createdById);
    return toList(
      await shoppingListRepository.createList(
        title,
        description,
        createdById,
        normalizeTags(tags),
        author?.currency,
      ),
      NO_ITEMS,
    );
  }

  /**
   * Sets a list's currency, which its author, ADMINs and MODs may, while none of its items has a
   * price (409 otherwise): prices are kept in the minor unit, so they would change their worth.
   */
  async setCurrency(listUuid: string, currency: string, userId: number): Promise<ShoppingList> {
    const access = await this.requireAccess(listUuid, userId);
    if (!canEdit(access)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_EDIT_FORBIDDEN',
        "Only the shopping list's author, ADMINs and MODs can edit it",
      );
    }
    requireKnownCurrency(currency);
    const list = await shoppingListRepository.setCurrency(access.id, currency, userId);
    if (!list) {
      throw new ConflictError(
        'SHOPPING_LIST_CURRENCY_LOCKED',
        "The currency can't change once items have prices",
      );
    }
    return toList(list, await countsOf(listUuid));
  }

  /** Deletes a list, with its assignments and tag links. Only its author and ADMINs may. */
  async deleteList(listUuid: string, userId: number): Promise<void> {
    const access = await this.requireAccess(listUuid, userId);
    if (!canDelete(access)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_DELETE_FORBIDDEN',
        "Only the shopping list's author and ADMINs can delete it",
      );
    }
    await shoppingListRepository.deleteList(access.id);
  }

  async assignListToUser(
    listUuid: string,
    userUuid: string,
    assignedById: number,
    role: Role = Role.USER,
  ): Promise<ShoppingListOnUser> {
    // Callers without any role on the list get the same answer as for a missing one.
    const list = await shoppingListRepository.findListAccess(listUuid, assignedById);
    const callerRole = list?.users[0]?.role;
    if (!list || !callerRole) throw new ForbiddenError('SHOPPING_LIST_NO_ACCESS', NO_ACCESS);

    if (!canAssign(callerRole)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_ASSIGN_FORBIDDEN',
        'Only users with sufficient permissions can assign shopping lists to other users',
      );
    }
    if (!canGiveRole(callerRole, role)) {
      throw new ForbiddenError(
        'SHOPPING_LIST_ROLE_NOT_ASSIGNABLE',
        `Only the shopping list's ADMINs can assign the ${role} role`,
      );
    }

    const userId = await userRepository.findIdByUuid(userUuid);
    if (userId === null) throw new NotFoundError('USER_NOT_FOUND', 'User not found');

    try {
      const assignment = await shoppingListRepository.assignListToUser(
        list.id,
        userId,
        assignedById,
        role,
      );
      // Deleted since the access check: answered like any list that doesn't exist.
      if (!assignment) throw new ForbiddenError('SHOPPING_LIST_NO_ACCESS', NO_ACCESS);
      return toListOnUser(assignment);
    } catch (err) {
      // The (listId, userId) primary key rejects a second assignment, also two at once.
      if (isPrismaError(err, 'P2002')) {
        throw new ConflictError(
          'SHOPPING_LIST_ALREADY_ASSIGNED',
          'The user is already assigned to the shopping list',
        );
      }
      throw err;
    }
  }
}

export const shoppingListService = new ShoppingListService();
