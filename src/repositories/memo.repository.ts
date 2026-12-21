import { randomUUID } from 'crypto';
import { prisma } from '../config/db';
import { Role } from '../generated/prisma/enums';
import { userSummarySelect } from './user.repository';
import { connectTags, ensureTags } from './tags';
import { escapeLike } from '../utils/like';
import type { ListPosition } from '../utils/listCursor';
import { retryOnWriteConflict } from '../utils/retryOnWriteConflict';
import {
  MemoGetPayload,
  MemoOnUserGetPayload,
  MemoOnUserSelect,
  MemoOnUserWhereInput,
  MemoSelect,
} from '../generated/prisma/models';

/**
 * Allowlists of memo fields that may be returned to API clients. Related users
 * and memos are identified by their uuid only; numeric ids stay internal.
 */
export const publicMemoSelect = {
  uuid: true,
  title: true,
  content: true,
  createdAt: true,
  updatedAt: true,
  version: true,
  author: { select: userSummarySelect },
  updatedBy: { select: userSummarySelect },
  tags: { select: { tag: { select: { name: true } } } },
} satisfies MemoSelect;

/** What an overview shows of a memo: not its content. */
const memoSummarySelect = { uuid: true, title: true, updatedAt: true } satisfies MemoSelect;

export const publicMemoOnUserSelect = {
  role: true,
  assignedAt: true,
  memo: { select: { uuid: true } },
  user: { select: { uuid: true } },
  assignedBy: { select: { uuid: true } },
} satisfies MemoOnUserSelect;

export const publicMemoOnUserWithMemoSelect = {
  ...publicMemoOnUserSelect,
  memo: { select: publicMemoSelect },
} satisfies MemoOnUserSelect;

/** A memo's assignee and who assigned them, with only what other users may see of them. */
export const publicMemoAssignmentSelect = {
  role: true,
  assignedAt: true,
  user: { select: userSummarySelect },
  assignedBy: { select: userSummarySelect },
} satisfies MemoOnUserSelect;

export type MemoSummary = MemoGetPayload<{ select: typeof memoSummarySelect }>;
export type PublicMemo = MemoGetPayload<{ select: typeof publicMemoSelect }>;
export type PublicMemoOnUser = MemoOnUserGetPayload<{ select: typeof publicMemoOnUserSelect }>;
export type PublicMemoOnUserWithMemo = MemoOnUserGetPayload<{
  select: typeof publicMemoOnUserWithMemoSelect;
}>;
export type PublicMemoAssignment = MemoOnUserGetPayload<{
  select: typeof publicMemoAssignmentSelect;
}>;

/** A memo's internal id, its author's id and the given user's role on it, if they have one. */
type MemoAccess = { id: number; authorId: number; users: { role: Role }[] };

/** An assignment as permission checks need it, with internal ids. */
export type AssignmentAccess = { userId: number; assignedById: number; role: Role };

/** Fields of a memo to change. Undefined ones are left as they are. */
type MemoChanges = { title?: string; content?: string; tagNames?: string[] };

/**
 * Restricts a memo list to memos carrying the given tags: `all` of them, or `any`
 * one of them, and with `q`, to memos whose title contains it. Tag names must already be
 * normalized.
 */
type MemoListFilter = { tags: string[]; match: 'all' | 'any'; q?: string };

/** A tag on the user's memos, with how many of them carry it. */
type UserTagCount = { name: string; _count: { memos: number } };

const tagWhere = (filter?: MemoListFilter): MemoOnUserWhereInput => {
  if (!filter || filter.tags.length === 0) return {};
  if (filter.match === 'any') {
    return { memo: { tags: { some: { tag: { name: { in: filter.tags } } } } } };
  }
  return { memo: { AND: filter.tags.map((name) => ({ tags: { some: { tag: { name } } } })) } };
};

/**
 * Memos whose title contains `q`. The memos table is utf8mb4_unicode_ci, so this ignores case
 * and accents without a raw query (unlike user search: the users table is binary).
 */
const titleWhere = (filter?: MemoListFilter): MemoOnUserWhereInput =>
  filter?.q ? { memo: { title: { contains: escapeLike(filter.q) } } } : {};

/** Which part of a list to return: at most `take` entries, starting after `after`. */
type ListPage = { take?: number; after?: ListPosition };

/**
 * Memos after the position, newest first. Equal creation times are told apart by uuid. It
 * compares the assignment's copies of them, which the list's index covers.
 */
const afterWhere = (after?: ListPosition): MemoOnUserWhereInput => {
  if (!after) return {};
  const { createdAt, uuid } = after;
  return {
    OR: [
      { memoCreatedAt: { lt: createdAt } },
      { memoCreatedAt: createdAt, memoUuid: { lt: uuid } },
    ],
  };
};

class MemoRepository {
  /**
   * The user's memos, newest first (by creation time, then uuid), optionally filtered by
   * tags and title, and paged. The order and the position come from the assignment's copies of
   * the memo's creation time and uuid, so a page is read from the (userId, memoCreatedAt,
   * memoUuid) index instead of sorting all of the user's memos; the filters are checked along it.
   */
  async listUserMemos(
    userId: number,
    filter?: MemoListFilter,
    page: ListPage = {},
  ): Promise<PublicMemoOnUserWithMemo[]> {
    return prisma.memoOnUser.findMany({
      // AND, not a spread: the conditions are on `memo`, and one would replace the other.
      where: { userId, AND: [tagWhere(filter), titleWhere(filter), afterWhere(page.after)] },
      orderBy: [{ memoCreatedAt: 'desc' }, { memoUuid: 'desc' }],
      take: page.take,
      select: publicMemoOnUserWithMemoSelect,
    });
  }

  /** How many memos the user is assigned to, their own included. */
  async countUserMemos(userId: number): Promise<number> {
    return prisma.memoOnUser.count({ where: { userId } });
  }

  /**
   * The `take` memos of the user that were edited last, by anyone, last edited first; one never
   * edited counts from its creation.
   * shortcut: sorts all of the user's memos; copy `updatedAt` to the assignments and index it, as
   * for the memo list (docs/memo-list-paging.md), once someone has many thousands.
   */
  async listRecentlyEditedMemos(userId: number, take: number): Promise<MemoSummary[]> {
    return prisma.memo.findMany({
      where: { users: { some: { userId } } },
      orderBy: [{ updatedAt: 'desc' }, { uuid: 'desc' }],
      take,
      select: memoSummarySelect,
    });
  }

  /** Tags on memos the user is assigned to, counting only those memos. */
  async listUserTags(userId: number): Promise<UserTagCount[]> {
    const onUsersMemos = { memo: { users: { some: { userId } } } };
    return prisma.tag.findMany({
      where: { memos: { some: onUsersMemos } },
      select: { name: true, _count: { select: { memos: { where: onUsersMemos } } } },
    });
  }

  /** For permission checks only. The result contains the memo's internal id. */
  async findMemoAccess(memoUuid: string, userId: number): Promise<MemoAccess | null> {
    return prisma.memo.findUnique({
      where: { uuid: memoUuid },
      select: {
        id: true,
        authorId: true,
        users: {
          where: { userId },
          select: { role: true },
        },
      },
    });
  }

  /** Everyone the memo is assigned to, in no particular order. */
  async listMemoAssignments(memoId: number): Promise<PublicMemoAssignment[]> {
    return prisma.memoOnUser.findMany({
      where: { memoId },
      select: publicMemoAssignmentSelect,
    });
  }

  /**
   * For permission checks only: the assignment of the user with this uuid to the memo,
   * or null if they are not assigned. The result contains internal ids. The uuid may be
   * in either case; the users table compares bytes and stores uuids lowercased.
   */
  async findAssignment(memoId: number, userUuid: string): Promise<AssignmentAccess | null> {
    return prisma.memoOnUser.findFirst({
      where: { memoId, user: { uuid: userUuid.toLowerCase() } },
      select: { userId: true, assignedById: true, role: true },
    });
  }

  /**
   * Removes the user's assignment to the memo and returns how many were removed, 0 or 1.
   * deleteMany doesn't throw when the row is already gone, e.g. after a concurrent removal.
   */
  async removeAssignment(memoId: number, userId: number): Promise<number> {
    const { count } = await prisma.memoOnUser.deleteMany({ where: { memoId, userId } });
    return count;
  }

  /** The user's assignment to the memo, with the memo, or null if they are not assigned. */
  async findUserMemo(memoUuid: string, userId: number): Promise<PublicMemoOnUserWithMemo | null> {
    return prisma.memoOnUser.findFirst({
      where: { userId, memo: { uuid: memoUuid } },
      select: publicMemoOnUserWithMemoSelect,
    });
  }

  /**
   * `tagNames` must already be normalized. The memo's uuid and creation time are set here, not
   * left to the defaults, because the author's assignment keeps copies of them.
   *
   * The memo, the author's assignment and the tag links are written in one transaction, which
   * can deadlock with others writing next to them, such as an account deletion; MySQL then
   * rolls it back (P2034), and it is run again.
   */
  async createMemo(
    title: string,
    content: string,
    createdById: number,
    tagNames: string[] = [],
  ): Promise<PublicMemo> {
    await ensureTags(tagNames);
    const uuid = randomUUID();
    const createdAt = new Date();
    return retryOnWriteConflict(() =>
      prisma.memo.create({
        data: {
          uuid,
          title,
          content,
          authorId: createdById,
          // A new memo counts as last changed when it was created, as with Prisma's own defaults.
          createdAt,
          updatedAt: createdAt,
          users: {
            create: {
              userId: createdById,
              assignedById: createdById,
              role: Role.ADMIN,
              memoCreatedAt: createdAt,
              memoUuid: uuid,
            },
          },
          tags: { create: connectTags(tagNames) },
        },
        select: publicMemoSelect,
      }),
    );
  }

  /**
   * Changes a memo's title and content, raises its version and records `updatedById` as its
   * last editor (Prisma sets `updatedAt`). Given `tagNames` replace all of its tags, and must
   * already be normalized.
   *
   * With `expectedVersion`, the memo is only changed while it still has that version, and
   * null is returned otherwise: the caller's edit was based on a memo that changed since.
   * Null is also returned when the memo was deleted meanwhile. The version is checked by
   * the conditional updateMany itself, not read first: it locks the row, so of two edits
   * of the same version, the second waits, then finds the version raised and changes
   * nothing. New tags are created and the memo's tags replaced in the same transaction,
   * after that check, so a refused edit leaves no trace. With no
   * changes at all, the memo is only read, so its version stays and other editors' saves
   * aren't refused for nothing.
   */
  async updateMemo(
    memoId: number,
    { title, content, tagNames }: MemoChanges,
    updatedById: number,
    expectedVersion?: number,
  ): Promise<PublicMemo | null> {
    const version = expectedVersion === undefined ? {} : { version: expectedVersion };
    if (title === undefined && content === undefined && tagNames === undefined) {
      return prisma.memo.findFirst({ where: { id: memoId, ...version }, select: publicMemoSelect });
    }
    return retryOnWriteConflict(() =>
      prisma.$transaction(async (tx) => {
        const { count } = await tx.memo.updateMany({
          where: { id: memoId, ...version },
          data: { title, content, updatedById, version: { increment: 1 } },
        });
        if (count === 0) return null;
        if (tagNames) {
          await ensureTags(tagNames, tx);
          await tx.memo.update({
            where: { id: memoId },
            data: { tags: { deleteMany: {}, create: connectTags(tagNames) } },
            select: { id: true },
          });
        }
        return tx.memo.findUniqueOrThrow({ where: { id: memoId }, select: publicMemoSelect });
      }),
    );
  }

  /**
   * Deletes a memo. The foreign keys cascade to its assignments and tag links; the
   * tags themselves stay, as other memos may use them.
   */
  async deleteMemo(memoId: number): Promise<void> {
    await prisma.memo.delete({ where: { id: memoId }, select: { id: true } });
  }

  /**
   * Assigns the memo to the user, with copies of the memo's creation time and uuid. Returns
   * null if the memo no longer exists; if it is deleted after it was read, the insert fails on
   * its foreign key (P2003).
   */
  async assignMemoToUser(
    memoId: number,
    userId: number,
    assignedById: number,
    role: Role,
  ): Promise<PublicMemoOnUser | null> {
    const memo = await prisma.memo.findUnique({
      where: { id: memoId },
      select: { createdAt: true, uuid: true },
    });
    if (!memo) return null;
    return prisma.memoOnUser.create({
      data: {
        memoId,
        userId,
        assignedById,
        role,
        memoCreatedAt: memo.createdAt,
        memoUuid: memo.uuid,
      },
      select: publicMemoOnUserSelect,
    });
  }
}

export const memoRepository = new MemoRepository();
