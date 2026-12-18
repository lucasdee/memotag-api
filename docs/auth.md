# Authentication and rate limiting

How users sign in and stay signed in, what a client must do for the refresh cookie to reach the API, and how the auth endpoints are rate-limited. The other endpoints are in [endpoints.md](endpoints.md).

## Authentication

- `POST /auth/register` creates a user and returns 201. Usernames are case-sensitive: `Alice` and `alice` are different users. They are stored in Unicode NFC, so the two encodings of an accented letter count as one name. Email addresses are stored lowercased (and in NFC), so they are unique regardless of case. While an admin has turned registration off (see [System settings](endpoints.md#system-settings)), it returns 403 `REGISTRATION_CLOSED` for any valid request and creates nothing; invalid ones still get 422.
- `POST /auth/login` returns an access token in the body. It sets the refresh token as a cookie: `HttpOnly`, `SameSite=Strict`, limited to the `/auth` path, and `Secure` in production.
- Protected endpoints take the access token as `Authorization: Bearer <token>`.
- `POST /auth/refresh` exchanges the cookie for a new access token and a new refresh token. Each refresh token works once:
  - If one that has already been used turns up again, it's treated as stolen. Every token from that login is revoked, so that device, and whoever copied the token, must log in again. The user's other devices stay logged in.
  - Two refreshes with the same token at the same moment don't count as reuse: one succeeds and the other gets 401.
- `POST /auth/logout` needs only the cookie, so it also works once the access token has expired. It ends that login's session and always clears the cookie.
- `POST /auth/revoke-expired-tokens` deletes every expired refresh token, of all users, and returns 204. Expired tokens no longer work, but nothing else deletes them, so they pile up in the database. It needs the access token of a global `ADMIN` (see [Global roles](endpoints.md#global-roles)); anyone else gets 403 `TOKENS_ADMIN_ONLY`.

Since the cookie is `SameSite=Strict`, the frontend must be on the same site as the API: the ports may differ, as with `localhost:5173` and `localhost:3000`. It must also send its requests with credentials, e.g. `credentials: 'include'` in `fetch`.

## Rate limiting

Login, register, refresh and account deletion (`DELETE /users/me`) are rate-limited per client IP. The limits are set by the `RATE_LIMIT_*` settings in [configuration.md](configuration.md).

- **Over the limit:** the client gets 429 `TOO_MANY_REQUESTS` with `RateLimit-Policy`, `RateLimit` and `Retry-After` headers.
- **One instance only:** counts are kept in memory. Several instances would each count separately, and would need a shared store such as Redis.
- **Behind a reverse proxy:** set `TRUST_PROXY`, or all clients share the proxy's IP and therefore one limit. Avoid `TRUST_PROXY=true`, which lets clients spoof their IP through `X-Forwarded-For`.
