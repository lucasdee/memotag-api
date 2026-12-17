import { prisma } from '../config/db';
import { retryOnWriteConflict } from '../utils/retryOnWriteConflict';

// Tags are shared by everything that can carry them, such as memos; each has its own table of
// links to them.

/**
 * Creates the tags that don't exist yet, with `client` (a transaction's, or the default).
 *
 * INSERT IGNORE skips tags that exist already, but concurrent inserts of the same new names
 * can still deadlock: each statement that finds a name taken holds a shared lock on it, and
 * then waits to insert the next name into a gap another one has locked. MariaDB rolls one of
 * them back (P2034). On its own, that statement is simply run again; in a transaction, the
 * caller retries the whole transaction instead. Inserting the names sorted makes every
 * statement take its locks in the same order, which keeps such deadlocks rare.
 */
export const ensureTags = async (names: string[], client?: Pick<typeof prisma, 'tag'>) => {
  if (names.length === 0) return;
  const data = [...names].sort().map((name) => ({ name }));
  if (client) {
    await client.tag.createMany({ data, skipDuplicates: true });
  } else {
    await retryOnWriteConflict(() => prisma.tag.createMany({ data, skipDuplicates: true }));
  }
};

/** Nested writes linking a memo, or anything else that carries tags, to existing tags. */
export const connectTags = (names: string[]) =>
  names.map((name) => ({ tag: { connect: { name } } }));
