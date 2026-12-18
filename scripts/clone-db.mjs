#!/usr/bin/env node
/*
 * Replaces the content of one Memotag database with a copy of another's, for local use, for
 * example to try a change against production data on a development database:
 *
 *   node scripts/clone-db.mjs --from .env.prod --to .env
 *
 * Each side is described by an env file with the DATABASE_* variables the API uses. Both
 * databases must have the same migrations applied: the script copies rows, never the schema.
 *
 * Memos, shopping lists with their items, the shopping catalog (categories, everyone's and each
 * user's own products) and the system settings, such as whether registration is open, are
 * copied with the users.
 *
 * Refresh tokens are not copied. The target's own are deleted, since its users are replaced and
 * a kept token could sign in as whoever now has that user id. Everyone signs in again there.
 *
 * This is a local tool: it is not part of the release that deployments upload.
 */
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs, parseEnv } from 'node:util';
import mariadb from 'mariadb';

/*
 * The tables copied, parents before children so that every foreign key finds its row. A table
 * that is in neither list stops the script, so a new table is never skipped by accident: add it
 * here in the order of its foreign keys.
 */
const COPIED_TABLES = [
  'users',
  'tags',
  'memos',
  'memos_on_users',
  'memos_on_tags',
  'system_settings',
  'shopping_categories',
  'system_products',
  'user_products',
  'shopping_lists',
  'shopping_lists_on_users',
  'shopping_lists_on_tags',
  'shopping_list_items',
];
const SKIPPED_TABLES = ['refresh_tokens', '_prisma_migrations'];

const BATCH_SIZE = 500;

const usage = `Usage: node scripts/clone-db.mjs --from <env file> --to <env file> [--yes]

Replaces everything in the database of --to with a copy of the database of --from, except
refresh tokens. Both env files need DATABASE_HOST, DATABASE_PORT, DATABASE_USER,
DATABASE_PASSWORD and DATABASE_NAME, and both databases the same migrations applied.

  --from  env file of the database to copy, e.g. .env.prod
  --to    env file of the database to replace, e.g. .env
  --yes   don't ask for confirmation`;

/** Reads the database settings from an env file, without touching process.env. */
const readDatabaseConfig = (file) => {
  let vars;
  try {
    vars = parseEnv(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${file}: ${error.message}`, { cause: error });
  }
  const required = (name) => {
    if (!vars[name]) throw new Error(`${name} is not set in ${file}`);
    return vars[name];
  };
  const port = Number(vars.DATABASE_PORT ?? 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DATABASE_PORT in ${file} must be a port number, got "${vars.DATABASE_PORT}"`);
  }
  return {
    file,
    host: required('DATABASE_HOST'),
    port,
    user: required('DATABASE_USER'),
    password: vars.DATABASE_PASSWORD ?? '',
    database: required('DATABASE_NAME'),
  };
};

const describe = (config) => `${config.database} on ${config.host}:${config.port} (${config.file})`;

const connect = (config) =>
  mariadb.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    // Dates are read and written as the strings the server stores, so no time zone conversion
    // can shift them between the two connections.
    dateStrings: true,
    // Errors must not print row values: they can be emails and password hashes.
    logParam: false,
  });

const quote = (identifier) => `\`${identifier.replaceAll('`', '``')}\``;

/** The base tables of the connection's database. */
const tablesOf = async (conn) =>
  (
    await conn.query(
      `SELECT TABLE_NAME AS name FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`,
    )
  ).map((row) => row.name);

/** The applied migrations, or undefined if Prisma has never migrated the database. */
const migrationsOf = async (conn) => {
  if (!(await tablesOf(conn)).includes('_prisma_migrations')) return undefined;
  const rows = await conn.query(
    `SELECT migration_name AS name FROM _prisma_migrations
     WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
  );
  return rows.map((row) => row.name);
};

const columnsOf = async (conn, table) =>
  (
    await conn.query(
      `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`,
      [table],
    )
  ).map((row) => row.name);

/** Identifies the server and database a connection reached, whatever host name led there. */
const identityOf = async (conn) => {
  const [row] = await conn.query('SELECT @@hostname AS host, @@port AS port, DATABASE() AS db');
  return `${row.host}:${row.port}/${row.db}`;
};

/** Stops unless both databases have the same migrations and no table unknown to this script. */
const checkSchemas = async (source, target) => {
  const [sourceMigrations, targetMigrations] = await Promise.all([
    migrationsOf(source.conn),
    migrationsOf(target.conn),
  ]);
  for (const side of [
    { ...source, migrations: sourceMigrations },
    { ...target, migrations: targetMigrations },
  ]) {
    if (side.migrations === undefined) {
      throw new Error(
        `${describe(side.config)} has no migrations applied. Apply them first, with its ` +
          'settings: npx prisma migrate deploy',
      );
    }
  }
  const missingInTarget = sourceMigrations.filter((name) => !targetMigrations.includes(name));
  const missingInSource = targetMigrations.filter((name) => !sourceMigrations.includes(name));
  if (missingInTarget.length > 0 || missingInSource.length > 0) {
    const lines = [
      ...missingInTarget.map((name) => `  only in the source: ${name}`),
      ...missingInSource.map((name) => `  only in the target: ${name}`),
    ];
    throw new Error(
      `The databases have different migrations applied:\n${lines.join('\n')}\n` +
        'Apply the missing ones (npx prisma migrate deploy) so that both have the same schema.',
    );
  }
  const unknown = (await tablesOf(source.conn)).filter(
    (table) => !COPIED_TABLES.includes(table) && !SKIPPED_TABLES.includes(table),
  );
  if (unknown.length > 0) {
    throw new Error(
      `This script doesn't know the table(s) ${unknown.join(', ')}. Add them to COPIED_TABLES ` +
        '(in the order of their foreign keys) or SKIPPED_TABLES in scripts/clone-db.mjs.',
    );
  }
};

const confirm = async (target) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      `Everything in ${target.database} will be deleted. Type its name to continue: `,
    );
    return answer.trim() === target.database;
  } finally {
    rl.close();
  }
};

/** Streams a table's rows from the source and inserts them into the target in batches. */
const copyTable = async (source, target, table) => {
  const columns = await columnsOf(source, table);
  const columnList = columns.map(quote).join(', ');
  const insert = `INSERT INTO ${quote(table)} (${columnList}) VALUES (${columns.map(() => '?').join(', ')})`;
  let batch = [];
  let copied = 0;
  const flush = async () => {
    if (batch.length === 0) return;
    await target.batch(insert, batch);
    copied += batch.length;
    batch = [];
  };
  const rows = source.queryStream({
    sql: `SELECT ${columnList} FROM ${quote(table)}`,
    rowsAsArray: true,
  });
  for await (const row of rows) {
    batch.push(row);
    if (batch.length >= BATCH_SIZE) await flush();
  }
  await flush();
  return copied;
};

const countRows = async (conn, table) => {
  const [row] = await conn.query(`SELECT COUNT(*) AS n FROM ${quote(table)}`);
  return Number(row.n);
};

const main = async () => {
  let args;
  try {
    args = parseArgs({
      options: {
        from: { type: 'string' },
        to: { type: 'string' },
        yes: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }).values;
  } catch (error) {
    console.error(`${error.message}\n\n${usage}`);
    return 2;
  }
  if (args.help) {
    console.log(usage);
    return 0;
  }
  if (!args.from || !args.to) {
    console.error(usage);
    return 2;
  }

  const sourceConfig = readDatabaseConfig(args.from);
  const targetConfig = readDatabaseConfig(args.to);

  const source = { config: sourceConfig, conn: await connect(sourceConfig) };
  let target;
  try {
    target = { config: targetConfig, conn: await connect(targetConfig) };
    if ((await identityOf(source.conn)) === (await identityOf(target.conn))) {
      throw new Error('The source and the target are the same database.');
    }
    await checkSchemas(source, target);

    console.log(`From: ${describe(sourceConfig)}`);
    console.log(`To:   ${describe(targetConfig)}`);
    if (!args.yes && !(await confirm(targetConfig))) {
      console.log('Nothing was changed.');
      return 1;
    }

    // One snapshot for every table, so rows written to the source meanwhile can't leave an
    // assignment or a tag link without its memo.
    await source.conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await source.conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');

    // One transaction on the target (DELETE rather than TRUNCATE, which would commit at once), so
    // a failure halfway leaves it as it was.
    await target.conn.beginTransaction();
    try {
      for (const table of ['refresh_tokens', ...COPIED_TABLES.toReversed()]) {
        await target.conn.query(`DELETE FROM ${quote(table)}`);
      }
      const copied = {};
      for (const table of COPIED_TABLES) {
        copied[table] = await copyTable(source.conn, target.conn, table);
        if ((await countRows(target.conn, table)) !== copied[table]) {
          throw new Error(`${table} doesn't hold the ${copied[table]} rows just copied into it.`);
        }
        console.log(`  ${table}: ${copied[table]} rows`);
      }
      await target.conn.commit();
    } catch (error) {
      // A rollback that fails too (the connection is gone) must not hide the first error.
      await target.conn.rollback().catch(() => {});
      throw error;
    }
    await source.conn.commit();

    console.log('  refresh_tokens: not copied, the target has none now');
    console.log('Done.');
    return 0;
  } finally {
    await source.conn.end();
    await target?.conn.end();
  }
};

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  },
);
