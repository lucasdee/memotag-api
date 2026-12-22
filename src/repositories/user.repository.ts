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

/** What re-checking a signed-in user's password needs: the hash, and the names a new one may not contain. */
type AccountCredentials = UserCredentials & { username: string; email: string };

/** What logging in checks: the credentials, and whether the email address is confirmed. */
type LoginCredentials = UserCredentials & {
  uuid: string;
  email: string;
  emailVerifiedAt: Date | null;
};

/** How a code that confirms an email address was received (see `useEmailCode`). */
type EmailCodeResult = 'VERIFIED' | 'INVALID' | 'EXPIRED';

/** Clears a pending code once the email address is confirmed. */
const NO_EMAIL_CODE = { emailCodeHash: null, emailCodeExpiresAt: null, emailCodeAttempts: 0 };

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
   * Users other than `excludeId`, optionally filtered by `search`, ordered by username. Accounts
   * whose email address isn't confirmed are left out: they can't log in, and nothing may refer to
   * them, as a new registration takes over one left unconfirmed (`deleteStaleUnverified`). For
   * the same reason `findIdByUuid` doesn't find them.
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
      WHERE id <> ${excludeId} AND emailVerifiedAt IS NOT NULL ${matches}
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

  /**
   * Creates the user in place of the unconfirmed account with this uuid. In one transaction, so
   * that the account stays if the new one is refused, say for an email already registered. If it
   * was confirmed meanwhile it isn't deleted, and its username refuses the new one (P2002).
   *
   * Registrations replacing the same account at once can deadlock (P2034) and are run again. READ
   * COMMITTED keeps that rare: under the default REPEATABLE READ, deleting an account another
   * one just replaced locks the gap it left, where their inserts then block each other.
   */
  async replaceUnverified(uuid: string, data: UserCreateInput): Promise<PublicUser> {
    const [, user] = await retryOnWriteConflict(() =>
      prisma.$transaction(
        [
          prisma.user.deleteMany({ where: { uuid, emailVerifiedAt: null } }),
          prisma.user.create({ data, select: publicUserSelect }),
        ],
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      ),
    );
    return user;
  }

  /**
   * Resolves a public uuid to the internal id used for relations, such as an assignment's. The
   * uuid may be in either case; the users table compares bytes and stores uuids lowercased.
   *
   * Accounts whose email address isn't confirmed aren't found: register hands their uuid to whoever
   * registered them, and an assignment to one would make its foreign key keep the account, and
   * the email address someone else gave it, from ever being taken over (`deleteStaleUnverified`).
   */
  async findIdByUuid(uuid: string): Promise<number | null> {
    const user = await prisma.user.findUnique({
      where: { uuid: uuid.toLowerCase(), emailVerifiedAt: { not: null } },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  /**
   * For credential checks only (login, confirming the email address, and registering over one's
   * own unconfirmed account). The result contains the password hash and must never be returned to
   * a client.
   */
  async findCredentialsByUsername(username: string): Promise<LoginCredentials | null> {
    return prisma.user.findUnique({
      where: { username },
      select: { id: true, uuid: true, password: true, email: true, emailVerifiedAt: true },
    });
  }

  /**
   * Deletes the unconfirmed accounts created before `createdBefore` with this username or this
   * email, so a new registration can take them. One statement per column, so each uses its
   * unique index (see `deleteUserWithContent`). Unconfirmed accounts never logged in, and neither
   * user search nor `findIdByUuid` finds them, so no memo, list or assignment refers to them.
   */
  async deleteStaleUnverified(username: string, email: string, createdBefore: Date): Promise<void> {
    const stale = { emailVerifiedAt: null, createdAt: { lt: createdBefore } };
    await prisma.user.deleteMany({ where: { username, ...stale } });
    await prisma.user.deleteMany({ where: { email, ...stale } });
  }

  /**
   * Deletes this account if its email address isn't confirmed. By uuid rather than username, as
   * another registration may have replaced the account meanwhile, and that one must stay.
   */
  async deleteUnverified(uuid: string): Promise<void> {
    await prisma.user.deleteMany({ where: { uuid, emailVerifiedAt: null } });
  }

  /**
   * Confirms the user's email address if `codeHash` is their pending code, it hasn't expired, and
   * fewer than `maxAttempts` tries were spent on it. A try is reserved before the code is
   * compared: compared first, guesses sent at the same moment would all pass the count before
   * any of them raised it. A user confirmed meanwhile, say from another tab, counts as VERIFIED.
   */
  async useEmailCode(id: number, codeHash: string, maxAttempts: number): Promise<EmailCodeResult> {
    const reserved = await prisma.user.updateMany({
      where: {
        id,
        emailVerifiedAt: null,
        emailCodeExpiresAt: { gt: new Date() },
        emailCodeAttempts: { lt: maxAttempts },
      },
      data: { emailCodeAttempts: { increment: 1 } },
    });
    if (reserved.count === 0) {
      const user = await prisma.user.findUnique({
        where: { id },
        select: { emailVerifiedAt: true },
      });
      return user?.emailVerifiedAt ? 'VERIFIED' : 'EXPIRED';
    }
    const { count } = await prisma.user.updateMany({
      where: { id, emailVerifiedAt: null, emailCodeHash: codeHash },
      data: { emailVerifiedAt: new Date(), ...NO_EMAIL_CODE },
    });
    return count === 1 ? 'VERIFIED' : 'INVALID';
  }

  /**
   * Gives an unconfirmed user a new code, with no tries spent, unless their current one expires
   * after `unlessExpiresAfter`, that is, it was sent too recently. Returns whether it did.
   */
  async replaceEmailCode(
    id: number,
    codeHash: string,
    expiresAt: Date,
    unlessExpiresAfter: Date,
  ): Promise<boolean> {
    const { count } = await prisma.user.updateMany({
      where: {
        id,
        emailVerifiedAt: null,
        OR: [{ emailCodeExpiresAt: null }, { emailCodeExpiresAt: { lte: unlessExpiresAfter } }],
      },
      data: { emailCodeHash: codeHash, emailCodeExpiresAt: expiresAt, emailCodeAttempts: 0 },
    });
    return count === 1;
  }

  /** Confirms every email address still waiting for its code: confirmation is no longer required. */
  async confirmPendingEmails(): Promise<void> {
    await prisma.user.updateMany({
      where: { emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date(), ...NO_EMAIL_CODE },
    });
  }

  /**
   * For re-checking the password of a signed-in user, with the username and email address a new
   * password may not contain. The result contains the password hash and must never be returned to
   * a client.
   */
  async findCredentialsById(id: number): Promise<AccountCredentials | null> {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, password: true, username: true, email: true },
    });
  }

  /**
   * Stores a new password hash; false if the user is gone. With `signOut`, it also deletes the
   * user's refresh tokens, except those of the login `keepFamilyId` (the caller's own, or none),
   * in the same transaction, so the password never changes without the other devices being
   * signed out. A new hash always differs from the stored one (bcrypt salts every hash), so the
   * update's count tells whether the user was there.
   *
   * A refresh that rotated a token just before this deletes it still saves the new token after,
   * and so keeps that device signed in, as with `revokeTokenFamily` on logout.
   */
  async updatePassword(
    id: number,
    passwordHash: string,
    signOut?: { keepFamilyId: string | null },
  ): Promise<boolean> {
    const update = () =>
      prisma.user.updateMany({ where: { id }, data: { password: passwordHash } });
    if (!signOut) return (await update()).count === 1;
    const { keepFamilyId } = signOut;
    // A refresh saving a token of this user at the same moment can deadlock with the delete.
    const [{ count }] = await retryOnWriteConflict(() =>
      prisma.$transaction([
        update(),
        prisma.refreshToken.deleteMany({
          where: { userId: id, ...(keepFamilyId ? { familyId: { not: keepFamilyId } } : {}) },
        }),
      ]),
    );
    return count === 1;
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
   * uses its index and locks only this user's rows. With one delete and an OR of both,
   * deletions of unrelated users deadlocked (docs/database.md).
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
