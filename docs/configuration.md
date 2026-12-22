# Configuration

The API reads its settings from environment variables, usually from a `.env` file in the working directory. This document lists every setting and what `NODE_ENV` changes. Where a deployed server gets its settings from is in [deployment.md](deployment.md).

## Environment

Copy the example file, then fill in your values:

```bash
cp .env.example .env
```

Every setting is checked at startup. A missing or malformed value stops the app with a message naming the variable. An empty value counts as unset.

**Required**

| Variable                              | Example                 | Description                                                                                    |
| ------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `PORT`                                | `3000`                  | Port the API listens on (1–65535).                                                             |
| `CORS_ORIGIN`                         | `http://localhost:5173` | Origin of the frontend that calls the API, here a Vite dev server. Only one origin is allowed. |
| `JWT_SECRET`                          |                         | Signs access tokens.                                                                           |
| `JWT_REFRESH_SECRET`                  |                         | Signs refresh tokens.                                                                          |
| `JWT_REFRESH_HASH_SECRET`             |                         | Key for the HMAC of refresh tokens, which is what the database stores.                         |
| `JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES` | `5`                     | Access token lifetime, a positive integer.                                                     |
| `JWT_REFRESH_TOKEN_EXPIRES_IN_DAYS`   | `7`                     | Refresh token lifetime, a positive integer.                                                    |
| `DATABASE_USER`                       | `db_user`               | Database user.                                                                                 |
| `DATABASE_PASSWORD`                   | `db_password`           | Database password.                                                                             |
| `DATABASE_HOST`                       | `localhost`             | Database host.                                                                                 |
| `DATABASE_PORT`                       | `3306`                  | Database port (1–65535).                                                                       |
| `DATABASE_NAME`                       | `db_name`               | Main database.                                                                                 |

Use three different long random values for the JWT secrets, for example from `openssl rand -hex 32`. `JWT_SECRET` and `JWT_REFRESH_SECRET` in particular must differ: with the same secret, a refresh token would also pass as an access token.

**Optional**

| Variable                  | Default                    | Description                                                                                                                                                                            |
| ------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | `development`              | `development`, `production` or `test` (see below).                                                                                                                                     |
| `DOCS_ENABLED`            | `true`, except production  | Serve Swagger UI at `/docs`.                                                                                                                                                           |
| `ACCESS_LOG_ENABLED`      | `true`, except tests       | Write the access log file (see [Logging](deployment.md#logging)).                                                                                                                      |
| `ACCESS_LOG_DIR`          | `logs`                     | Folder for `access.log`. A relative path is resolved against the working directory.                                                                                                    |
| `TRUST_PROXY`             | unset: no proxy is trusted | Behind a reverse proxy: the number of proxy hops (e.g. `1`), or trusted addresses or subnets, comma-separated.                                                                         |
| `RATE_LIMIT_ENABLED`      | `true`                     | Turn the rate limits on or off.                                                                                                                                                        |
| `RATE_LIMIT_LOGIN_MAX`    | `10`                       | Login requests, and separately account deletions, password changes and email confirmations, per client IP per 15 minutes.                                                              |
| `RATE_LIMIT_REGISTER_MAX` | `5`                        | Register requests, and separately requests for a new email code, per client IP per hour.                                                                                               |
| `RATE_LIMIT_REFRESH_MAX`  | `60`                       | Refresh requests per client IP per 15 minutes.                                                                                                                                         |
| `BCRYPT_COST`             | `12`                       | bcrypt cost of new password hashes, 4–14, and at least 10 in production (see below).                                                                                                   |
| `PASSWORD_BREACH_CHECK`   | `true`, except tests       | Ask Have I Been Pwned whether a new password appeared in a data breach (see [Password policy](auth.md#password-policy)). Only the first 5 characters of the password's SHA-1 are sent. |
| `SHADOW_DATABASE_NAME`    | unset: a temporary one     | Shadow database for `prisma migrate dev` (see [Migrations](database.md#migrations)).                                                                                                   |

The `*_ENABLED` settings accept exactly `true` or `false`.

**Email**

| Variable                  | Example               | Description                                                                                                          |
| ------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_SUPPORT_SMTP_HOST` | `smtp.example.com`    | SMTP server of the mailbox the API sends its emails from.                                                            |
| `EMAIL_SUPPORT_SMTP_PORT` | `465`                 | Its port (1–65535). 465 uses TLS from the start; any other port upgrades with STARTTLS, which production insists on. |
| `EMAIL_SUPPORT_USER`      | `support@example.com` | The mailbox's login, and the address the emails come from.                                                           |
| `EMAIL_SUPPORT_PASS`      |                       | The mailbox's password.                                                                                              |

Set all four or none. Production requires them: they send the codes that confirm new users' email addresses (see [Confirming email addresses](auth.md#confirming-email-addresses)). Elsewhere, without them, the API prints each email to the console, code included, so development needs no mailbox. The tests set them empty, so a mailbox in a local `.env` never gets their emails.

Each step of `BCRYPT_COST` doubles the work of a hash, for an attacker and for every register, login, password change and account deletion alike. A cost below 10 is for test runs only: memotag-pwa's end-to-end tests run the API at 4, as they register hundreds of users. The top is 14, not bcrypt's 31, so that a typo such as 21 for 12 can't make every login take minutes.

Choose it before the first user registers, and don't change it on a server that has users. Each hash keeps the cost it was made with, so existing passwords keep the old cost until their owners change them. Logins with an unknown username are checked against a dummy hash at the new cost (see [auth.md](auth.md)), so after a change, response times would tell which usernames exist. Existing passwords still work after a change; only that protection is lost.

`NODE_ENV` changes the following:

- `production`: the refresh cookie gets `Secure`, so browsers only send it over HTTPS. `/docs` is off and there is no console request log. The email settings are required, and the connection to the mail server must use TLS.
- `test`: no access log file and no console request log.
- `development`, or anything else: Swagger UI at `/docs`, the access log file and a colored console request log.
