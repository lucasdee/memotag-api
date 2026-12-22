# Development

How to work on the API: the generated files, the tests, linting and what CI checks. How the code is laid out and the rules it relies on are in [CLAUDE.md](../CLAUDE.md).

## OpenAPI / Swagger

After changing a controller or DTO, regenerate the OpenAPI spec and routes (this is also part of `build`), then commit both files. CI fails if they are out of date.

```bash
npm run tsoa:spec
npm run tsoa:routes
```

The generated spec is available at `src/docs/swagger.json`, and the running app serves Swagger UI at `/docs`. It is off when `NODE_ENV=production`, unless `DOCS_ENABLED=true` is set; `DOCS_ENABLED=false` turns it off in any environment.

## API types

`generated/api.ts` holds TypeScript types (and a fetch client) for the API, generated from `src/docs/swagger.json`. It is committed because [memotag-pwa](https://github.com/lucasdee/memotag-pwa) takes its API types from it. After regenerating the spec, regenerate this file too (this is also part of `build`) and commit it. CI fails if it is out of date.

```bash
npm run types:generate
```

## Emails

Without the `EMAIL_SUPPORT_*` settings (see [configuration.md](configuration.md#environment)), the API prints each email to its console instead of sending it. To try confirming an email address, turn on `emailVerificationRequired` as a global `ADMIN` (`PATCH /settings`, or System settings in memotag-pwa), register, and read the code from the console line `Email to …: Your Memotag code: 12345678`.

To see the emails as a mail client would, point the four settings at a local mail catcher such as [Mailpit](https://mailpit.axllent.org/): port `1025`, and any user and password once it accepts any login (`MP_SMTP_AUTH_ACCEPT_ANY=1`, `MP_SMTP_AUTH_ALLOW_INSECURE=1`).

## Password breach check

In development, registering and changing a password ask Have I Been Pwned whether the new password appeared in a breach (see [Password policy](auth.md#password-policy)). Offline, the check logs `Could not check a password against Pwned Passwords, allowing it` and lets the password through; `PASSWORD_BREACH_CHECK=false` in `.env` skips it.

## Testing

The tests need no `.env`: their settings are in `vitest.config.mts`. They form two Vitest projects:

- `unit`: mocks Prisma or the repositories, and needs no database.
- `db`: files named `*.db.test.ts`. They run against a throwaway MySQL 8.0 in Docker, the version the hosted databases run, defined in `compose.test.yml`. Before these tests, the database is started on `127.0.0.1:3308` (set `TEST_DB_PORT` to change the port) and the migrations are applied. Every test starts with an empty database. The container keeps running for the next run. Its data lives in memory, so removing it resets it.

The database in `.env` is never touched by the tests, and neither is a mailbox: `vitest.config.mts` sets the `EMAIL_SUPPORT_*` settings empty, and the tests that send emails mock `config/mailer.ts`.

Run all tests in watch mode (needs Docker):

```bash
npm run test
```

Run only the unit tests, without Docker, or only the database tests:

```bash
npm run test:unit
npm run test:db
```

Run all tests once, with coverage:

```bash
npm run test:coverage
```

Remove the test database:

```bash
npm run test:db:down
```

## Lint and format

Check, or fix what can be fixed:

```bash
npm run lint
npm run format:check
npm run typecheck:test   # the tests, which the build leaves out
npm run docs:check       # every link and #anchor in the docs, and those between them and memotag-pwa's
npm run lint:fix
npm run format
```

## Continuous integration

CI (`.github/workflows/ci.yml`) runs on pushes to `main` and on pull requests. It fails on high or critical `npm audit` advisories, builds the project with the settings of `.env.example`, checks that the committed `swagger.json`, `routes.ts` and `generated/api.ts` match what the build generates, and runs lint, the Prettier check, the type check of the tests, and all tests with coverage.

The database tests start the MySQL of `compose.test.yml` themselves, as they do locally, and apply the migrations to it. So they fail if a migration doesn't apply, and `migrations.db.test.ts` fails if the result differs from `schema.prisma`, for example after a schema change without a migration.

A second job checks the links in the docs (`npm run docs:check`), with memotag-pwa checked out beside the API: every relative link and `#anchor` must lead somewhere, and so must the links between the two repos' docs, both ways. Renaming a heading the app's docs link to fails the pull request that renames it.

## Troubleshooting

- **Every test file fails with "No test suite found"** on Windows: Vitest was started from Git Bash, where the root resolves as `c:/…` instead of `C:/…`. Run it from PowerShell. It isn't a regression.
- **The database tests can't start their MySQL**: another program has port 3308. Set `TEST_DB_PORT` to a free one. memotag-pwa's E2E database uses 3307.
- **A Prisma command fails on a missing setting**, even `prisma generate`: `prisma.config.ts` loads `src/config/env.ts`, which needs every required variable. Have a complete `.env`, or copy `.env.example` as CI does.
- **Types from `src/generated/prisma` are missing or stale** after pulling a schema change: the client isn't committed, so run `npm run prisma:generate`.
- **CI fails on generated files** you didn't touch: a controller or DTO changed without regenerating them. Run `npm run tsoa:spec && npm run tsoa:routes && npm run types:generate` and commit the result.
