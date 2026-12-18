# Database

The API stores everything in MySQL or MariaDB through Prisma. This document covers the migrations, copying one database into another, and how the `users` table compares text.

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

Never edit a migration that has already been applied somewhere: Prisma stores a checksum of each one and reports a mismatch.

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

## Collation of the users table

The `users` table uses the `utf8mb4_bin` collation, so it compares text byte for byte and usernames are case-sensitive. The migration `20261202120000_users_table_binary` sets it for the whole table, because `schema.prisma` can't declare a collation. When you change a `User` field, the migration that `prisma migrate dev` generates names no collation, so the column keeps the table's, and you don't need to edit it. What must ignore case does so in code: emails are stored lowercased, user search names `utf8mb4_unicode_ci` in its query, and user uuids are lowercased before lookups. A test in `user.repository.db.test.ts` checks that every text column of `users` is `utf8mb4_bin`.
