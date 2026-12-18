import { prisma } from '../config/db';
import { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { UserCreateInput, UserGetPayload, UserSelect } from '../generated/prisma/models';
import { likeContaining } from '../utils/like';
import { retryOnWriteConflict } from '../utils/retryOnWriteConflict';

/**
 * Allowlist of user fields that may be returned to API clients.
 * New columns stay private until they are explicitly added here.
 */
export const publicUserSelect = {
  uuid: true,
  username: true,
  email: true,
  displayName: true,
  role: true,
  currency: true,
  createdAt: true,
} satisfies UserSelect;

type PublicUser = UserGetPayload<{ select: typeof publicUserSelect }>;

/**
 * Allowlist of user fields that any signed-in user may see of others, for example
 * to pick an assignee. Leaves out the email address and the role.
 */
export const userSummarySelect = {
  uuid: true,
  username: true,
  displayName: true,
} satisfies UserSelect;

type UserSummaryRow = UserGetPayload<{ select: typeof userSummarySelect }>;

/** Allowlist of user fields that admins see to manage global roles: the summary and the role. */
export const userRoleSelect = { ...userSummarySelect, role: true } satisfies UserSelect;

type UserRoleRow = UserGetPayload<{ select: typeof userRoleSelect }>;

type UserSearch = {
  /** Left out of the results: the user who searches. */
  excludeId: number;
  /** A substring of the username or the display name, ignoring case. */
  search?: string;
  limit: number;
  offset: number;
};

type UserCredentials = { id: number; password: string };

/** Users whose username or display name contains `text`, ignoring case and accents. */
const nameContains = (text: string) =>
  Prisma.sql`(username COLLATE utf8mb4_unicode_ci LIKE ${likeContaining(text)}
    OR displayName COLLATE utf8mb4_unicode_ci LIKE ${likeContaining(text)})`;

class UserRepository {
  async findById(id: number): Promise<PublicUser | null> {
    return prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
  }

  /**
   * Changes the user's own fields and returns them; null if the account is gone. Undefined
   * fields stay as they are. The update's count can't tell: with nothing to change it is 0.
   */
  async updateUser(
    id: number,
    changes: { displayName?: string | null; currency?: string },
  ): Promise<PublicUser | null> {
    await prisma.user.updateMany({ where: { id }, data: changes });
    return this.findById(id);
  }

  /**
   * Users other than `excludeId`, optionally filtered by `search`, ordered by username.
   *
   * The users table compares bytes (utf8mb4_bin), so usernames are case-sensitive, but
   * searching and ordering name utf8mb4_unicode_ci to ignore case and accents. Prisma can't
   * override a column's collation, hence the raw query; it returns the same fields as
   * `userSummarySelect`.
   */
  async searchUsers({ excludeId, search, limit, offset }: UserSearch): Promise<UserSummaryRow[]> {
    const matches = search ? Prisma.sql`AND ${nameContains(search)}` : Prisma.empty;
    return prisma.$queryRaw<UserSummaryRow[]>`
      SELECT uuid, username, displayName
      FROM users
      WHERE id <> ${excludeId} ${matches}
      ORDER BY username COLLATE utf8mb4_unicode_ci, username
      LIMIT ${limit} OFFSET ${offset}`;
  }

  /**
   * Users with their global roles, ordered by username like `searchUsers`. With `search`, any
   * user whose username or display name contains it; without, only users whose role is above
   * USER, the ones an admin looks after. Returns the same fields as `userRoleSelect`.
   */
  async searchUsersWithRoles({
    search,
    limit,
    offset,
  }: Omit<UserSearch, 'excludeId'>): Promise<UserRoleRow[]> {
    const matches = search ? nameContains(search) : Prisma.sql`role <> ${Role.USER}`;
    return prisma.$queryRaw<UserRoleRow[]>`
      SELECT uuid, username, displayName, role
      FROM users
      WHERE ${matches}
      ORDER BY username COLLATE utf8mb4_unicode_ci, username
      LIMIT ${limit} OFFSET ${offset}`;
  }

  /**
   * Gives the user with this uuid (in either case) the global role and returns them with it.
   * Returns 'NOT_FOUND' if there is no such user, and 'LAST_ADMIN', changing nothing, if they
   * are the only ADMIN and the role isn't ADMIN: someone must always be able to manage the system.
   *
   * The ADMIN rows are locked before they are counted. Of two admins demoting each other at
   * once, the second then waits for the first and counts the one admin left; counting without
   * the lock, both would see two admins and leave none. `role` has no index, so the locking
   * read scans every row. Under the default REPEATABLE READ it would keep them all locked, and
   * the gaps between them, holding back sign-ups and other users' changes; READ COMMITTED
   * keeps only the rows that match, the ADMIN rows.
   */
  async setRole(uuid: string, role: Role): Promise<UserRoleRow | 'NOT_FOUND' | 'LAST_ADMIN'> {
    const target = uuid.toLowerCase();
    return retryOnWriteConflict(() =>
      prisma.$transaction(
        async (tx) => {
          const admins = await tx.$queryRaw<{ uuid: string }[]>`
            SELECT uuid FROM users WHERE role = ${Role.ADMIN} FOR UPDATE`;
          if (role !== Role.ADMIN && admins.length === 1 && admins[0].uuid === target) {
            return 'LAST_ADMIN' as const;
          }
          const { count } = await tx.user.updateMany({ where: { uuid: target }, data: { role } });
          if (count === 0) return 'NOT_FOUND' as const;
          return tx.user.findUniqueOrThrow({ where: { uuid: target }, select: userRoleSelect });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      ),
    );
  }

  async createUser(data: UserCreateInput): Promise<PublicUser> {
    return prisma.user.create({
      data,
      select: publicUserSelect,
    });
  }

  async existsByUsername(username: string): Promise<boolean> {
    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return user !== null;
  }

  /**
   * Resolves a public uuid to the internal id used for relations. The uuid may be in
   * either case; the users table compares bytes and stores uuids lowercased.
   */
  async findIdByUuid(uuid: string): Promise<number | null> {
    const user = await prisma.user.findUnique({
      where: { uuid: uuid.toLowerCase() },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  /**
   * For credential checks only (login). The result contains the password hash
   * and must never be returned to a client.
   */
  async findCredentialsByUsername(username: string): Promise<UserCredentials | null> {
    return prisma.user.findUnique({
      where: { username },
      select: { id: true, password: true },
    });
  }

  /**
   * For re-checking the password of a signed-in user. The result contains the
   * password hash and must never be returned to a client.
   */
  async findCredentialsById(id: number): Promise<UserCredentials | null> {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, password: true },
    });
  }

  /**
   * Deletes a user in one transaction, with:
   * - the memos and shopping lists they wrote; the foreign keys cascade to all assignments and
   *   tag links on them,
   * - the assignments they made to other users' memos and lists, and their own assignments to them,
   * - their refresh tokens and own products, through the foreign keys' cascade.
   * Tags stay, as other memos and lists may use them. Returns false if the user was already gone.
   *
   * When an author and a user assigned to one of their memos or lists are deleted at the same time,
   * both transactions lock the same assignments, and the database can roll one of them back
   * as a deadlock (Prisma's P2034). That one is then run again.
   *
   * The assignments are deleted by userId and by assignedById separately, so each delete
   * uses its index and locks only this user's rows. One delete with an OR of both scans
   * the whole table, locking every assignment, and deletions of unrelated users deadlock.
   */
  async deleteUserWithContent(id: number): Promise<boolean> {
    const [, , , , , , { count }] = await retryOnWriteConflict(() =>
      prisma.$transaction([
        prisma.memo.deleteMany({ where: { authorId: id } }),
        prisma.memoOnUser.deleteMany({ where: { userId: id } }),
        prisma.memoOnUser.deleteMany({ where: { assignedById: id } }),
        prisma.shoppingList.deleteMany({ where: { authorId: id } }),
        prisma.shoppingListOnUser.deleteMany({ where: { userId: id } }),
        prisma.shoppingListOnUser.deleteMany({ where: { assignedById: id } }),
        // deleteMany doesn't throw when a concurrent request already deleted the user.
        prisma.user.deleteMany({ where: { id } }),
      ]),
    );
    return count === 1;
  }
}

export const userRepository = new UserRepository();
