import { randomUUID } from 'crypto';
import { prisma } from '../../config/db';
import type { Prisma, RefreshToken, User } from '../../generated/prisma/client';
import type { Role } from '../../generated/prisma/enums';

/**
 * Helpers for the tests of the `db` project, which run against the MySQL of
 * compose.test.yml through the app's own Prisma client. src/__test__/db/setup.ts
 * empties the database before every test.
 */

/** Deletes every row, children first, so no foreign key is violated. */
export const resetDb = () =>
  prisma.$transaction([
    prisma.shoppingListItem.deleteMany(),
    prisma.memoOnTag.deleteMany(),
    prisma.memoOnUser.deleteMany(),
    prisma.shoppingListOnTag.deleteMany(),
    prisma.shoppingListOnUser.deleteMany(),
    prisma.shoppingList.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.memo.deleteMany(),
    prisma.tag.deleteMany(),
    prisma.userProduct.deleteMany(),
    prisma.systemProduct.deleteMany(),
    prisma.shoppingCategory.deleteMany(),
    prisma.user.deleteMany(),
    prisma.systemSettings.deleteMany(),
  ]);

let seeded = 0;

/**
 * Inserts a user directly, with the password column. `password` must already be a hash
 * if the user should be able to log in.
 */
export const seedUser = (overrides: Partial<Prisma.UserCreateInput> = {}): Promise<User> => {
  const n = ++seeded;
  return prisma.user.create({
    data: {
      username: `seeded${n}`,
      password: '',
      email: `seeded${n}@example.com`,
      ...overrides,
    },
    omit: { password: false },
  });
};

/** Stores a refresh token of the user that expires in a minute, under a made-up hash. */
export const seedRefreshToken = (
  user: Pick<User, 'id'>,
  overrides: Partial<Omit<Prisma.RefreshTokenUncheckedCreateInput, 'userId'>> = {},
): Promise<RefreshToken> =>
  prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: `hash-${randomUUID()}`,
      expiresAt: new Date(Date.now() + 60_000),
      familyId: randomUUID(),
      ...overrides,
    },
  });

/** The internal id of the memo with this uuid, or undefined if there is none. */
export const memoIdOf = async (memoUuid: string) =>
  (await prisma.memo.findUnique({ where: { uuid: memoUuid }, select: { id: true } }))?.id;

/**
 * Changes when a memo was created, together with its assignments' copies of that time, which
 * the memo list sorts by. Tests use it to give memos a known order.
 */
export const setMemoCreatedAt = async (memoId: number, createdAt: Date) => {
  await prisma.memo.update({ where: { id: memoId }, data: { createdAt } });
  await prisma.memoOnUser.updateMany({ where: { memoId }, data: { memoCreatedAt: createdAt } });
};

/**
 * Changes when a shopping list was created, with its assignments' copies of that time, which the
 * lists are sorted by. Tests use it to give lists a known order.
 */
export const setListCreatedAt = async (listUuid: string, createdAt: Date) => {
  await prisma.shoppingList.update({ where: { uuid: listUuid }, data: { createdAt } });
  await prisma.shoppingListOnUser.updateMany({
    where: { listUuid },
    data: { listCreatedAt: createdAt },
  });
};

/** The where clause for the user's assignment to the memo. */
const assignmentOf = async (user: Pick<User, 'id'>, memoUuid: string) => ({
  memoId_userId: { memoId: (await memoIdOf(memoUuid))!, userId: user.id },
});

/** Changes the user's assignment to the memo directly, e.g. to demote a memo's author. */
export const updateAssignment = async (
  user: Pick<User, 'id'>,
  memoUuid: string,
  data: { role?: Role; assignedAt?: Date },
) => {
  await prisma.memoOnUser.update({ where: await assignmentOf(user, memoUuid), data });
};

/** Removes the user's assignment to the memo directly, bypassing the API's checks. */
export const deleteAssignment = async (user: Pick<User, 'id'>, memoUuid: string) => {
  await prisma.memoOnUser.delete({ where: await assignmentOf(user, memoUuid) });
};

/**
 * Waits until a transaction waits for a lock: then the next lock that closes a cycle deadlocks.
 * Read from the transactions in InnoDB's status report: MySQL refreshes
 * information_schema.INNODB_TRX only after 0.1 s without reads, so polled every 10 ms it never
 * shows the wait. The report's last deadlock, above the transactions, says LOCK WAIT too.
 */
const waitForLockWait = async () => {
  for (let tries = 0; tries < 200; tries++) {
    const [{ Status }] = await prisma.$queryRaw<{ Status: string }[]>`SHOW ENGINE INNODB STATUS`;
    const transactions = Status.slice(Status.indexOf('LIST OF TRANSACTIONS'));
    if (transactions.includes('LOCK WAIT')) return;
    await new Promise((wait) => setTimeout(wait, 10));
  }
  throw new Error('No transaction waited for a lock');
};

/**
 * Runs `write`, a transaction that inserts a row and then a row of another table, so that
 * MySQL rolls it back once as the victim of a deadlock. Another transaction first locks the
 * index gap `write`'s second insert goes into (`gap`, a locking read that finds nothing), so
 * that insert waits for it; then it locks the row `write` inserted first (`inserted`), and waits
 * for `write` in turn. Having written more rows, the other transaction is the one MySQL keeps.
 * Resolves to what `write` returned, or to the error it threw.
 */
export const asDeadlockVictim = async <T>(
  write: () => PromiseLike<T>,
  gap: Prisma.Sql,
  inserted: Prisma.Sql,
): Promise<{ result: T } | { error: unknown }> => {
  let outcome!: Promise<{ result: T } | { error: unknown }>;
  await prisma.$transaction(
    async (tx) => {
      await tx.tag.createMany({
        data: Array.from({ length: 20 }, (_, i) => ({ name: `deadlock-weight-${i}` })),
      });
      await tx.$queryRaw(gap);
      outcome = Promise.resolve(write()).then(
        (result) => ({ result }),
        (error: unknown) => ({ error }),
      );
      await waitForLockWait();
      await tx.$queryRaw(inserted);
    },
    { timeout: 20_000 },
  );
  return outcome;
};

/** Every row of every table, in a stable order, to check that a request changed nothing. */
export const snapshotDb = async () => ({
  users: await prisma.user.findMany({ orderBy: { id: 'asc' }, omit: { password: false } }),
  refreshTokens: await prisma.refreshToken.findMany({ orderBy: { id: 'asc' } }),
  memos: await prisma.memo.findMany({ orderBy: { id: 'asc' } }),
  memosOnUsers: await prisma.memoOnUser.findMany({
    orderBy: [{ memoId: 'asc' }, { userId: 'asc' }],
  }),
  tags: await prisma.tag.findMany({ orderBy: { id: 'asc' } }),
  memosOnTags: await prisma.memoOnTag.findMany({ orderBy: [{ memoId: 'asc' }, { tagId: 'asc' }] }),
  systemSettings: await prisma.systemSettings.findMany(),
  shoppingCategories: await prisma.shoppingCategory.findMany({ orderBy: { id: 'asc' } }),
  systemProducts: await prisma.systemProduct.findMany({ orderBy: { id: 'asc' } }),
  userProducts: await prisma.userProduct.findMany({ orderBy: { id: 'asc' } }),
  shoppingLists: await prisma.shoppingList.findMany({ orderBy: { id: 'asc' } }),
  shoppingListsOnUsers: await prisma.shoppingListOnUser.findMany({
    orderBy: [{ listId: 'asc' }, { userId: 'asc' }],
  }),
  shoppingListItems: await prisma.shoppingListItem.findMany({ orderBy: { id: 'asc' } }),
  shoppingListsOnTags: await prisma.shoppingListOnTag.findMany({
    orderBy: [{ listId: 'asc' }, { tagId: 'asc' }],
  }),
});

export { prisma };
