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

## Cleaning up expired refresh tokens

Every refresh saves a new row in `refresh_tokens` and keeps the one it replaced, marked `revoked`, so that a reused token can be recognized. memotag-pwa refreshes shortly before each access token expires, so an open app adds a row about every `JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES`. Logging out and reuse detection delete a login's rows, but rows of logins that simply end stay after they expire, and nothing deletes them on its own (see [roadmap.md](roadmap.md)).

Until then, an admin deletes them now and then, through the API:

```bash
API=https://api.example.com
TOKEN=$(curl -s "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"username": "an-admin", "password": "…"}' | jq -r .accessToken)
curl -i -X POST "$API/auth/revoke-expired-tokens" -H "Authorization: Bearer $TOKEN"   # 204
```

or in the database: `DELETE FROM refresh_tokens WHERE expiresAt < NOW(3);`. Either only removes tokens that no longer work, so nobody is signed out.

## Findings

What we ran into, and why things are the way they are:

- **Rotated tokens are kept, not deleted.** Rotation used to delete the old token, so presenting it again looked like any logged-out token: a 401, while the thief who copied it kept a session beside the victim's. Keeping the row, marked `revoked`, lets the API recognize reuse and end that login (the token's family) for both.
- **Only the request that flips `revoked` issues new tokens.** Two tabs refreshing with the same token at once is not theft: the conditional `updateMany` lets one win, and the other gets a plain 401 without revoking the family. memotag-pwa also shares one refresh across its tabs (a Web Lock), so this rarely happens.
- **Login runs bcrypt even for unknown usernames**, against a dummy hash of the same cost (fixed for the default `BCRYPT_COST`, made at startup for any other). Rejecting them early answered in about a millisecond instead of the ~250 ms a wrong password takes, which told anyone which usernames exist. Register still answers 409 for a taken username, limited to 5 attempts per IP per hour.
- **Passwords are limited to 72 bytes, not characters.** bcrypt ignores everything after the 72nd byte, and `@maxLength 72` counts characters, so a password of accented letters or emoji could be cut short silently. Register and login check the UTF-8 length first.
- **HS256 only.** Without an `algorithms` option, `jwt.verify` also accepted HS384 and HS512 tokens, depending on the library's defaults. Signing and verifying now name one algorithm (`config/jwt.ts`), and tests check that HS512 and `alg: none` tokens are refused.
- **Logout needs only the cookie.** It used to require a valid access token too, so a client whose access token had expired couldn't log out without refreshing first. The cookie is the credential for the session it ends, and the response always clears it.
- **A wrong password on account deletion is 403, not 401.** A 401 makes clients refresh their token and retry, which would send the wrong password twice.
