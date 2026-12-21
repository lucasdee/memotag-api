# Deployment and operations

How the API is built and run in production, how `main` reaches the servers, and what it offers for running it: logs, health checks and shutdown.

## Production

Build the project (generates the Prisma client, routes/spec via `tsoa` and API types, then compiles TypeScript):

```bash
npm run build
```

Start the compiled app:

```bash
npm run start
```

## Automatic deployment

`.github/workflows/deploy.yml` deploys `main` to two GitHub Environments, `test` and `production`, on a host that runs the app with Phusion Passenger (`app.js`). It starts after every successful CI run of a push to `main`, builds once, deploys to `test`, and then, after approval in the `production` environment, deploys the same build to production. Each deployment (`deploy-environment.yml`):

1. applies the migrations with `prisma migrate deploy` from the runner, so migrations must be backward compatible: the previous release runs until the restart;
2. writes `.env` from the environment's secrets and variables;
3. uploads `dist/`, `app.js`, `package.json`, `package-lock.json` and `.env` over explicit FTPS, never `node_modules/`;
4. connects over SSH with a key the server restricts to one command, which installs the production dependencies and restarts the app;
5. checks that `/health/ready` answers 200 at `API_BASE_URL`.

To redeploy or roll back, run the workflow by hand (Actions → Deploy → Run workflow) with the commit to deploy; it must be on `main`. Migrations aren't rolled back, which is safe only because every migration works with the release before it (see [database.md](database.md#migrations-and-releases)).

A release that memotag-pwa needs goes first: deploy the API, then the app's change that uses it.

### Settings per environment

Each GitHub Environment (`test`, `production`) holds the settings below. The deployment writes the server's `.env` from them, and fails before uploading anything if a required one is empty or holds a character `.env` can't (a double quote, a backslash or a line break), or if the optional `BCRYPT_COST` is set outside 10–14. What each setting means is in [configuration.md](configuration.md).

| Name                                       | Kind     | Used for                                                         |
| ------------------------------------------ | -------- | ---------------------------------------------------------------- |
| `DATABASE_HOST`, `DATABASE_NAME`           | secret   | The migrations and `.env`                                        |
| `DATABASE_USER`, `DATABASE_PASSWORD`       | secret   | The migrations and `.env`                                        |
| `DATABASE_PORT`                            | variable | The migrations and `.env`                                        |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`         | secret   | `.env`                                                           |
| `JWT_REFRESH_HASH_SECRET`                  | secret   | `.env`                                                           |
| `JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES`      | variable | `.env`                                                           |
| `JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS`        | variable | `.env`                                                           |
| `NODE_ENV`, `PORT`, `CORS_ORIGIN`          | variable | `.env`                                                           |
| `EMAIL_SUPPORT_SMTP_HOST`                  | secret   | `.env`: the mailbox the API sends from                           |
| `EMAIL_SUPPORT_USER`, `EMAIL_SUPPORT_PASS` | secret   | `.env`: the mailbox the API sends from                           |
| `EMAIL_SUPPORT_SMTP_PORT`                  | variable | `.env`: the mailbox the API sends from                           |
| `BCRYPT_COST`                              | secret   | `.env`, only when set; unset, the API hashes at 12 (see below)   |
| `FTP_HOST`, `FTP_USER`, `FTP_PASS`         | secret   | The FTPS upload                                                  |
| `FTP_PORT`                                 | variable | The FTPS upload                                                  |
| `DEPLOY_PATH`                              | secret   | The app's folder on the server                                   |
| `SSH_HOST`, `SSH_USER`, `SSH_KEY`          | secret   | The install and restart over SSH                                 |
| `SSH_PORT`, `SSH_KNOWN_HOSTS`              | variable | The SSH connection; `SSH_KNOWN_HOSTS` pins the server's host key |
| `API_BASE_URL`                             | variable | The final check of `/health/ready`                               |

`BCRYPT_COST` is the one optional setting. Set it, if at all, before the first user registers in that environment, never later: existing passwords keep the cost they were hashed with, and response times would then tell which usernames exist (see [configuration.md](configuration.md#environment)).

`TRUST_PROXY` is set to `1` (one proxy hop) by `deploy-environment.yml` itself, so it isn't a setting of the environments. A new runtime setting must be added to the `.env` step of `deploy-environment.yml` and to both environments.

### First deployment

After the first deployment to an environment, nobody can manage the system: global roles are only changed by an `ADMIN`. Register an account through memotag-pwa or `POST /auth/register`, then make it the first admin in the database:

```sql
UPDATE users SET role = 'ADMIN' WHERE username = '…';
```

From then on, admins give roles in the app (Settings > System) or with `PUT /users/{userUuid}/role`.

### Findings

- **`workflow_run`, not a step in CI.** The deployment starts after CI's run has finished, so CI's `cancel-in-progress` (a newer push cancels an older run) can never stop an upload halfway. It deploys the commit CI tested, not the tip of `main`, which may have moved on.
- **One build for both environments.** The build embeds no settings, so the build that passed `test` is the one approved for production.
- **Ports are variables, the rest secrets.** GitHub masks a secret's value wherever it appears in the log, and a short one such as `21`, `22` or `3306` garbled unrelated lines, migration names among them.
- **The restart is confirmed by its output, not its exit code.** The server's one allowed SSH command may not report a failed install in its exit code, so the step looks for the host's confirmation text. The server colours it with terminal escape codes, which the step removes before matching; an early test deployment failed on them.
- **Keys pasted on Windows** may carry CRLF line endings, which `ssh` rejects; the step removes them. A non-default `SSH_PORT` must be written as `[host]:port` in `SSH_KNOWN_HOSTS`.
- **`secrets: inherit`** in `deploy.yml`: without it, the called workflow gets none of the environment's secrets.

## Logging

Requests are logged in Apache `combined` format to `access.log`, rotated daily, in the `logs` folder of the working directory. Set `ACCESS_LOG_DIR` to use another folder (a relative path is resolved against the working directory). File logging is off when `NODE_ENV=test`, unless `ACCESS_LOG_ENABLED=true` is set; `ACCESS_LOG_ENABLED=false` turns it off in any environment.

Outside production and tests, requests are also logged to the console in a short, colored format.

## Health checks and shutdown

For load balancers and orchestrators, without auth and not in the access log:

- `GET /health` (liveness): `200 {"status":"ok"}` while the process is running. It doesn't touch the database.
- `GET /health/ready` (readiness): `200 {"status":"ok"}` when the database answers, `503 {"status":"unavailable"}` when it doesn't.

On `SIGTERM` or `SIGINT` the server stops accepting connections, lets requests in progress finish, closes the database pool and exits. If that takes longer than 10 seconds, or a second signal arrives, it exits right away with code 1.
