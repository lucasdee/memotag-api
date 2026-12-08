import { defineConfig } from 'prisma/config';
import { env } from './src/config/env';
import { databaseUrl } from './src/config/databaseUrl';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: databaseUrl(env.db, env.db.name),
    // Used by `prisma migrate dev` to detect schema drift. Without it, Prisma creates and
    // drops a temporary shadow database instead.
    shadowDatabaseUrl:
      env.db.shadowName === undefined ? undefined : databaseUrl(env.db, env.db.shadowName),
  },
});
