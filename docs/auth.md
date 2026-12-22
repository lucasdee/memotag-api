# Authentication and rate limiting

How users sign in and stay signed in, what a client must do for the refresh cookie to reach the API, the rules for new passwords, changing a password, and how the auth endpoints are rate-limited. The other endpoints are in [endpoints.md](endpoints.md).

## Authentication

- `POST /auth/register` creates a user and returns 201. Usernames are case-sensitive: `Alice` and `alice` are different users. They are stored in Unicode NFC, so the two encodings of an accented letter count as one name. Email addresses are stored lowercased (and in NFC), so they are unique regardless of case. The password must follow the [password policy](#password-policy). While an admin has turned registration off (see [System settings](endpoints.md#system-settings)), it returns 403 `REGISTRATION_CLOSED` for any valid request and creates nothing; invalid ones still get 422. While an admin requires email addresses to be confirmed, the new account can't log in until its owner enters the code emailed to it (see [Confirming email addresses](#confirming-email-addresses)).
- `POST /auth/login` returns an access token in the body, or 403 `EMAIL_NOT_VERIFIED` for an account whose email address isn't confirmed yet (only once the password is right). It sets the refresh token as a cookie: `HttpOnly`, `SameSite=Strict`, limited to the `/auth` path, and `Secure` in production.
- Protected endpoints take the access token as `Authorization: Bearer <token>`.
- `POST /auth/refresh` exchanges the cookie for a new access token and a new refresh token. Each refresh token works once:
  - If one that has already been used turns up again, it's treated as stolen. Every token from that login is revoked, so that device, and whoever copied the token, must log in again. The user's other devices stay logged in.
  - Two refreshes with the same token at the same moment don't count as reuse: one succeeds and the other gets 401.
- `POST /auth/logout` needs only the cookie, so it also works once the access token has expired. It ends that login's session and always clears the cookie.
- `PUT /auth/password` changes the signed-in user's password and returns 204. It takes `currentPassword`, `newPassword`, which must follow the [password policy](#password-policy), `signOutOtherDevices`, true unless given, and `language`, of the email about the change. A wrong current password is 403 `INCORRECT_PASSWORD`, not 401, so clients don't refresh and send it again.
  - Unless `signOutOtherDevices` is false, it signs out every other device: it deletes the user's refresh tokens, in the same transaction as the new password, except those of the login whose refresh cookie comes with the request, so the device that changed the password stays signed in, in all its tabs. Without a cookie, or with one that isn't the user's, every login ends.
  - Access tokens already issued stay valid until they expire (`JWT_ACCESS_TOKEN_EXPIRES_IN_MINUTES`), as after account deletion. A device that refreshes in the very moment of the change may keep its new token, as with logout.
  - Once the new password is stored, it emails the account's address, in `language` (`en`, the default, or `pl`), so that the owner of an account someone else took over hears of it: when the password changed (in UTC), whether the other devices were signed out, and to reply to the email if the change wasn't theirs. The address is a confirmed one, as only confirmed accounts can log in. If the email can't be sent, the error is only logged and the answer is still 204, unlike the codes' 503 `EMAIL_SEND_FAILED`: the password has changed by then.
- `POST /auth/revoke-expired-tokens` deletes every expired refresh token, of all users, and returns 204. Expired tokens no longer work, but nothing else deletes them, so they pile up in the database. It needs the access token of a global `ADMIN` (see [Global roles](endpoints.md#global-roles)); anyone else gets 403 `TOKENS_ADMIN_ONLY`.

Since the cookie is `SameSite=Strict`, the frontend must be on the same site as the API: the ports may differ, as with `localhost:5173` and `localhost:3000`. It must also send its requests with credentials, e.g. `credentials: 'include'` in `fetch`.

## Password policy

New passwords, at `POST /auth/register` and `PUT /auth/password`, must:

- be 12 to 72 characters long, and at most 72 bytes in UTF-8 (see [Findings](#findings)),
- have a lowercase and an uppercase letter, a digit (0–9) and a symbol. Letters of any script count, so `ą` and `Ł` do, and a symbol is anything that is neither a letter nor a digit, spaces and emoji included,
- not contain the username, or the part of the email address before the `@` when it has at least 3 characters, ignoring case.

Breaking any of these is 422 `VALIDATION_FAILED`, with the message on the field (`password` or `newPassword`). memotag-pwa checks them the same way before it sends anything. Two more checks have codes of their own, so clients can word them in their language:

- 422 `PASSWORD_TOO_COMMON`: the password's letters alone, ignoring case, spell one of the most common passwords (`utils/commonPasswords.ts`, the 4,848 made of letters only among the 10,000 found most often in breaches). Under the rules above, a common password becomes the same word with digits and a symbol added, such as `Password123!` or `Welcome2024!`; several words together, as in a passphrase, pass.
- 422 `PASSWORD_BREACHED`: the password appears in [Have I Been Pwned](https://haveibeenpwned.com/Passwords)'s Pwned Passwords. Only the first 5 hex characters of its SHA-1 leave the server (the range API, with padding). The check gives up after 2 seconds, and lets the password through if the service can't be reached or answers an error. `PASSWORD_BREACH_CHECK=false` turns it off; it is off in tests (see [configuration.md](configuration.md#environment)).

Login doesn't check these rules, so passwords set before them keep working until their owners change them.

## Confirming email addresses

An admin can require new accounts to confirm their email address (`emailVerificationRequired` in [System settings](endpoints.md#system-settings), off by default). While it is on:

- `POST /auth/register` creates the account unconfirmed and emails it an 8-digit code, valid for 15 minutes, in `language` (`en`, the default, or `pl`). If the email can't be sent, the account is removed again and the answer is 503 `EMAIL_SEND_FAILED`, so registering again works at once.
- `POST /auth/verify-email` takes `username`, `password` and `code`, confirms the address and logs in like `POST /auth/login` (tokens in the body, refresh cookie). A wrong code is 403 `VERIFICATION_CODE_INVALID`. After 5 wrong tries, once the code has expired, or without one, it is 403 `VERIFICATION_CODE_EXPIRED`, and a new code is needed. An account that is already confirmed is just logged in.
- `POST /auth/verify-email/resend` takes `username`, `password` and `language`, and emails a new code, which replaces the old one and has 5 tries again. It answers 204, and does nothing if the account is confirmed or the last code went out less than a minute ago.
- An account left unconfirmed for 24 hours is deleted when someone registers its username or email, so a mistyped address, or someone else's, doesn't hold them for good.
- Registering again with the username and password of an unconfirmed account replaces it at once, whatever its age, so whoever mistyped their email address can go back and correct it. Its code stops working, and a new one goes to the new address. With another password it stays 409 `USERNAME_TAKEN`. If the new address is already registered (409 `DUPLICATE_VALUE`), the old account stays, and its code still works. With the same address as before, the account also stays: it takes the new display name, and a new code is emailed only if the last one went out at least a minute ago, as for a resend.
- Unconfirmed accounts don't show up in `GET /users`, and assigning one to a memo or list is 404 `USER_NOT_FOUND`, even by its uuid. Nobody shares with an account that can't log in, and no assignment keeps one, and the email address it was given, from being taken over.

Turning the setting off confirms every account still waiting for its code, so they can log in. Accounts registered while it is off are confirmed at once, and so is every account that existed before the setting did.

Without the `EMAIL_SUPPORT_*` settings, which production requires, the API prints each email to its console instead of sending it (see [configuration.md](configuration.md#environment)).

## Rate limiting

Login, register, refresh, password changes (`PUT /auth/password`), account deletion (`DELETE /users/me`), confirming an email address and asking for a new code are rate-limited per client IP. The limits are set by the `RATE_LIMIT_*` settings in [configuration.md](configuration.md).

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
- **Login runs bcrypt even for unknown usernames**, against a dummy hash of the same cost (fixed for the default `BCRYPT_COST`, made at startup for any other). Rejecting them early answered in about a millisecond instead of the ~250 ms a wrong password takes, which told anyone which usernames exist. Register still answers 409 for a taken username, limited to 5 attempts per IP per hour. It runs bcrypt for every taken username, against the dummy hash if the account is confirmed, so the time doesn't tell which accounts are still unconfirmed.
- **Passwords are limited to 72 bytes, not characters.** bcrypt ignores everything after the 72nd byte, and `@maxLength 72` counts characters, so a password of accented letters or emoji could be cut short silently. Register, login, account deletion and password changes check the UTF-8 length first.
- **HS256 only.** Without an `algorithms` option, `jwt.verify` also accepted HS384 and HS512 tokens, depending on the library's defaults. Signing and verifying now name one algorithm (`config/jwt.ts`), and tests check that HS512 and `alg: none` tokens are refused.
- **Logout needs only the cookie.** It used to require a valid access token too, so a client whose access token had expired couldn't log out without refreshing first. The cookie is the credential for the session it ends, and the response always clears it.
- **Confirming an email address takes the password again.** The code screen then needs no token of its own: the app still holds what the user just typed into the register or login form. The password also means only the account's owner can spend the code's tries.
- **A try at a code is spent before the code is compared.** Compared first, guesses sent at the same moment all passed the count of tries before any of them raised it. The update that spends a try holds the row's lock and checks the count, so 10 wrong guesses at once get 5 `VERIFICATION_CODE_INVALID` and 5 `VERIFICATION_CODE_EXPIRED`.
- **Codes are stored as an HMAC**, keyed with `JWT_REFRESH_HASH_SECRET`. All 10^8 codes can be hashed in moments, so a plain hash would give a leaked database's codes away.
- **Turning confirmation off confirms the waiting accounts.** Off then means nobody is asked for a code, and an unconfirmed account is always one that never logged in. That is what makes deleting it, for a registration that takes it over, safe.
- **A wrong password on account deletion or a password change is 403, not 401.** A 401 makes clients refresh their token and retry, which would send the wrong password twice.
- **Changing the password is under `/auth`, not `/users/me`.** The refresh cookie's path is `/auth`, so only there does it come with the request and tell which login is the caller's. Under `/users/me`, the endpoint would have to end every login and answer with a new one, tokens and cookie, as login does. A refresh running in another tab of the same browser at that moment would still send the old cookie, get a 401, and sign that tab out.
- **The common-password check looks at the letters only.** An exact match against a list of common passwords catches almost nothing once a digit, a symbol and both cases are required: of the 100,000 passwords found most often in breaches, only 118 have 12 or more characters with a letter, a digit and a symbol, and they are personal strings rather than what people type. What people type is a common word with them added, which the letters give away.
- **The breach check fails open.** Registering and changing a password must not stop working while Have I Been Pwned is down or slow, and the other rules still apply.
