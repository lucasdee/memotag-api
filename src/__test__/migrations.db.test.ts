import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const prismaCli = resolve(root, 'node_modules/prisma/build/index.js');

describe('migrations', () => {
  // global-setup.ts applied every migration to the empty test database (a migration that
  // doesn't apply stops the db tests there), and the tests only change rows. So the database
  // has the schema the migrations make, which must be the one schema.prisma describes: a schema
  // change without its migration fails here.
  it('make the database schema.prisma describes', () => {
    const diff = spawnSync(
      process.execPath,
      [
        prismaCli,
        'migrate',
        'diff',
        '--from-config-datasource',
        '--to-schema',
        'prisma/schema.prisma',
        '--exit-code',
      ],
      // The project's env (vitest.config.mts) names the test database, as for global-setup.ts.
      { cwd: root, encoding: 'utf8', env: process.env },
    );

    // Exit code 2: they differ, and the output is the SQL a new migration needs
    // (`npx prisma migrate dev` creates it).
    expect(diff.status, `${diff.stdout}${diff.stderr}`).toBe(0);
  }, 60_000);
});
