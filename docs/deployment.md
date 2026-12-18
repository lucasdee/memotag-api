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

To redeploy or roll back, run the workflow by hand (Actions → Deploy → Run workflow) with the commit to deploy; it must be on `main`. Migrations aren't rolled back.

## Logging

Requests are logged in Apache `combined` format to `access.log`, rotated daily, in the `logs` folder of the working directory. Set `ACCESS_LOG_DIR` to use another folder (a relative path is resolved against the working directory). File logging is off when `NODE_ENV=test`, unless `ACCESS_LOG_ENABLED=true` is set; `ACCESS_LOG_ENABLED=false` turns it off in any environment.

Outside production and tests, requests are also logged to the console in a short, colored format.

## Health checks and shutdown

For load balancers and orchestrators, without auth and not in the access log:

- `GET /health` (liveness): `200 {"status":"ok"}` while the process is running. It doesn't touch the database.
- `GET /health/ready` (readiness): `200 {"status":"ok"}` when the database answers, `503 {"status":"unavailable"}` when it doesn't.

On `SIGTERM` or `SIGINT` the server stops accepting connections, lets requests in progress finish, closes the database pool and exits. If that takes longer than 10 seconds, or a second signal arrives, it exits right away with code 1.
