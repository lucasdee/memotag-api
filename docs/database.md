# Database

The API stores everything in MySQL 8.0 (8.0.43), the version the hosted databases run, through Prisma. Prisma reaches MySQL through its MariaDB driver adapter (`@prisma/adapter-mariadb` and the `mariadb` driver), which is its adapter for both; the name is Prisma's. The database tests run on the same MySQL version in Docker. This document gives an overview of the tables, covers the migrations and how they are released, copying one database into another, how the `users` table compares text, and what we learned about locks and deadlocks.

## Data model

`prisma/schema.prisma` is the source of truth; this is the overview. Every table has a numeric `id` that never leaves the API, apart from the four join tables (`*_on_users`, `*_on_tags`), which are keyed by the pair of ids they link; what clients address has a `uuid`.

| Table                     | Holds                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `users`                   | Accounts: username (case-sensitive), email (lowercased), bcrypt password hash, display name, global role, default currency         |
| `refresh_tokens`          | The HMAC of each refresh token, its login (`familyId`), whether it was rotated (`revoked`), and when it expires                    |
| `memos`                   | Title, markdown content, author, `version`, and who edited it last                                                                 |
| `memos_on_users`          | Who a memo is shared with, their role on it, who assigned them, and copies of the memo's `createdAt` and `uuid` for the list index |
| `tags`                    | Tag names, shared by memos and shopping lists                                                                                      |
| `memos_on_tags`           | Which memo carries which tag                                                                                                       |
| `system_settings`         | One row of settings, such as `registrationEnabled`                                                                                 |
| `shopping_categories`     | Categories, their `position` in the shop order and their icon                                                                      |
| `system_products`         | Products everyone can pick, each with a default category and unit                                                                  |
| `user_products`           | Each user's own products                                                                                                           |
| `shopping_lists`          | Title, markdown description, currency, author, `version`, and who edited it last                                                   |
| `shopping_lists_on_users` | Like `memos_on_users`, for lists                                                                                                   |
| `shopping_lists_on_tags`  | Which list carries which tag                                                                                                       |
| `shopping_list_items`     | Name, note, quantity (`amount`), unit, unit price, category, the product it was picked from, and who added, edited and checked it  |

Deleting a memo or a list deletes its assignments, tag links and items with it (`ON DELETE CASCADE`). The foreign keys to a user's own memos, lists and assignments restrict, so account deletion removes that content itself, first (`deleteUserWithContent`). Links to who edited, added or checked something are cleared instead (`SET NULL`), so deleting an account never deletes other users' content. How the shopping tables relate is in [shopping-lists.md](shopping-lists.md).

## Migrations

Migrations live in `prisma/migrations` and are committed. Apply them to a new or existing database with:

```bash
npx prisma migrate deploy
```

After changing `prisma/schema.prisma`, create and apply a new migration during development, then commit it:

```bash
npx prisma migrate dev --name <describe-the-change>
```

`prisma migrate dev` checks for schema drift in a shadow database. Set `SHADOW_DATABASE_NAME` to an empty database it may use; unset, Prisma creates and drops a temporary one, which needs a database user allowed to create databases (often not the case on shared hosting). `prisma migrate deploy` needs no shadow database, so servers and deployments can leave it unset.

Migrations are applied in the order of their folder names. `migrate dev` names a new one after the current time, but some committed ones carry a time set by hand, later in their day (`20261218220000_drop_system_currency`), so one made the same day can sort before them. Check that a new migration sorts last; if it doesn't, rename its folder before it is applied anywhere, and reset any database `migrate dev` already applied it to under the old name.

Never edit a migration that has already been applied somewhere: Prisma stores a checksum of each one and reports a mismatch.

The database tests apply every migration to an empty MySQL database, and `migrations.db.test.ts` fails if the result differs from `schema.prisma`, so a schema change without its migration fails CI.

## Migrations and releases

A deployment applies the migrations before it uploads the new code (see [deployment.md](deployment.md#automatic-deployment)), so for a while the previous release runs against the new schema. Every migration must work with both releases:

- **Adding** a table, or a column that is nullable or has a default, is safe in one release.
- **A new required column** takes two: add it nullable and fill it, with the release that starts writing it; then make it `NOT NULL` once that release is in production. The memo list's sort index was deployed like that (see [memo-list-paging.md](memo-list-paging.md#how-it-was-deployed)).
- **Removing a column** takes two releases too: first one that no longer reads or writes it (every query selects columns by name), then the migration that drops it. If the column has a `@default`, the previous release still names it in every `INSERT`, as Prisma writes the defaults into its inserts, so it fails to create rows once the column is gone. [shopping-lists.md](shopping-lists.md#how-it-was-deployed) has both cases.
- **Migrations aren't rolled back** when a release is. A rollback runs the older code against the newer schema, which is safe only because of the rules above.

## Copying a database

`scripts/clone-db.mjs` replaces everything in one database with a copy of another, for example to try a change locally against production data. Each database is given by an env file with the `DATABASE_*` variables (see [configuration.md](configuration.md)):

```bash
node scripts/clone-db.mjs --from .env.prod --to .env
```

- It copies users (with their password hashes, so everyone can log in with their own password, and their default currency), memos, shopping lists with their items, tags, assignments, tag links, the shopping catalog (categories, `SYSTEM` products and users' own products) and the system settings (such as whether registration is open), keeping their ids, uuids and timestamps. It doesn't copy refresh tokens, and deletes the target's, so everyone signs in again there.
- Both databases must have the same migrations applied (run `npx prisma migrate deploy` against the target first); the script checks this and copies rows, not the schema.
- It asks you to type the target database's name before deleting anything (`--yes` skips this), and refuses when both files lead to the same database.
- The source is read from one consistent snapshot, and the target is written in one transaction, so a failure leaves it as it was. Stop an API that uses the target while the script runs.
- It is meant to run on your machine only, and isn't part of the release that deployments upload. The target then holds real users' emails and password hashes: treat it like the source.
- It stops on a table it doesn't know, so that no table is skipped by accident. A migration that adds a table must add it to `COPIED_TABLES` (in the order of its foreign keys) or `SKIPPED_TABLES` in the script: nothing in CI runs it, so a missing table only shows when someone needs the script.

## Collation of the users table

The `users` table uses the `utf8mb4_bin` collation, so it compares text byte for byte and usernames are case-sensitive. The migration `20261202120000_users_table_binary` sets it for the whole table, because `schema.prisma` can't declare a collation. When you change a `User` field, the migration that `prisma migrate dev` generates names no collation, so the column keeps the table's, and you don't need to edit it. What must ignore case does so in code: emails are stored lowercased, user search names `utf8mb4_unicode_ci` in its query, and user uuids are lowercased before lookups. A test in `user.repository.db.test.ts` checks that every text column of `users` is `utf8mb4_bin`.

## Locks and deadlocks

The API runs on InnoDB, where concurrent writes can deadlock. MySQL then rolls one transaction back (Prisma's P2034). What we found, and the rules that came out of it:

- **Retry what can deadlock.** Transactions that can deadlock go through `retryOnWriteConflict`, which makes up to 3 attempts in all. Their queries must be built inside the callback, so each attempt runs fresh ones. A nested create is a transaction too: creating a memo or a shopping list writes it and its author's assignment together. Creating memos deadlocked in 4 of 20 CI runs of memotag-pwa's end-to-end tests, a 500 each time, while the API was saturated hashing passwords. Both creates are retried now.
- **Insert new unique values sorted.** Creating several memos with the same new tags at once deadlocked in CI: `INSERT IGNORE` keeps a lock on a name it finds taken, then waits for a gap another statement holds. It passed 20 runs locally, and failed about half the runs only with 30 creates at once. `ensureTags` now inserts the names sorted, so every statement locks them in the same order, and retries; 6 × 30 stress rounds then passed every time.
- **Delete by indexed columns, one statement each.** Account deletion removed assignments with `userId = ? OR assignedById = ?`, which MySQL 8.0 runs as an index merge of both indexes. 100 deletions of unrelated users, 20 at a time, needed 35 retries in each of three runs, and 10 still failed after 3 attempts (a 500). Two statements, each on its own index, lock only that user's rows, and the same runs needed no retry.
- **Let the database settle races.** Uniqueness is checked by the unique index (Prisma P2002 → a 409), and edits by a conditional `updateMany` on the expected `version`, never by reading first and writing after.
- **Lock what a check depends on, and no more.** `UserRepository.setRole` counts the admins with `SELECT … FOR UPDATE` before demoting one, so two admins demoting each other at once can't leave none. `role` has no index, so the locking read scans every row: the transaction runs in `READ COMMITTED`, which keeps only the matching rows locked. Under the default `REPEATABLE READ` it would lock the whole table and its gaps, holding back sign-ups.

## Findings

- **The collation moved from the column to the table.** At first only `users.username` was `utf8mb4_bin`. The `MODIFY` that `prisma migrate dev` generates for a changed column names no collation, so the column fell back to the table's `utf8mb4_unicode_ci` unless someone added the `COLLATE` back by hand. With the whole table binary, a generated migration keeps it: changing `username` to `VARCHAR(65)` on a throwaway database showed it.
- **Emails are length-checked after normalizing.** Lowercasing can lengthen a string (`İ` becomes two code points), so `normalizeNew*` checks the length again after NFC and lowercasing.
- **The retry test forces a real deadlock** rather than hoping for one. A test that deleted users who share memos deadlocked on every local run, but on CI runners never, and failed there. `retryOnWriteConflict.db.test.ts` now has two transactions lock two users in opposite order, each waiting until the other holds its first lock, so the retry is tested on every run.
- **A create can be made a deadlock's victim on purpose.** The transaction that deadlocked with memo creation in CI didn't show up in any local run. `asDeadlockVictim` (`src/__test__/helpers/test-db.ts`) makes one instead: another transaction locks the gap the author's assignment goes into, waits until the create is blocked there, then locks the memo row the create already inserted. It has written more rows, so MySQL rolls back the create. To see that the create waits, it reads `SHOW ENGINE INNODB STATUS` every 10 ms. `information_schema.INNODB_TRX` would show the wait too, but MySQL refreshes it only after 0.1 s without reads, so polled that often it never changes.
