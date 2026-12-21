# Roadmap

Suggested next steps for the API, from what the code, its `shortcut:` comments and these docs leave open. None is planned yet; each says why it matters and what it would touch. [memotag-pwa](https://github.com/lucasdee/memotag-pwa) keeps its own, in its `docs/`.

## Change your password

Nobody can change their password: besides registering and logging in, the only endpoint that takes one is `DELETE /users/me`. A password that leaked stays valid until the account is deleted.

- `PUT /users/me/password` with `currentPassword` and `newPassword`, the new one checked as at registration (6–72 characters, at most 72 bytes). A wrong current password is 403, as for `DELETE /users/me`, so the PWA doesn't refresh and retry it, and the endpoint is rate-limited like account deletion, which also takes a password (see [auth.md](auth.md#rate-limiting)).
- It logs out every other device. The refresh cookie is `Path=/auth` (`utils/cookie.ts`), so it never reaches this endpoint, which therefore can't tell which login is the caller's. Instead it revokes all of the user's refresh tokens and answers with a new login, tokens and refresh cookie, as `POST /auth/login` does, so the device that changed the password stays signed in.
- A forgotten password needs more. The API can send email now (`config/mailer.ts`, for the codes that confirm addresses, see [auth.md](auth.md#confirming-email-addresses)), so a reset could email a code the same way, but only to addresses that were confirmed. Until then, the smallest way back in is an `ADMIN` setting a temporary password (`PUT /users/{userUuid}/password`, like `PUT /users/{userUuid}/role`), which the user then changes.

## Delete expired refresh tokens on their own

Every refresh adds a row to `refresh_tokens`, and rows of logins that end without logging out stay after they expire, as only `POST /auth/revoke-expired-tokens` deletes them and nothing calls it (see [auth.md](auth.md#cleaning-up-expired-refresh-tokens)). An open app adds a row about every 5 minutes, so the table only grows.

- The smallest fix: delete the user's own expired tokens whenever they log in or refresh, in the same repository call (`tokenRepository`). It needs no job and no setting, and a user who never returns leaves only their last login's rows.
- Or a daily job that calls the existing `revokeExpiredTokens`. The host runs the app under Passenger, which may stop an idle process, so an in-process timer isn't reliable there; a cron job calling the endpoint or the SQL in [auth.md](auth.md#cleaning-up-expired-refresh-tokens) is.

## Relevance search and memo content

`GET /memos?q=` matches titles only, newest first. [memo-list-paging.md](memo-list-paging.md#later-relevance-search) plans the next step: a `FULLTEXT` index on `memos(title, content)`, `sort=relevance`, and a cursor of its own. Shopping lists could follow the same way for their titles and item names. memotag-pwa's search would then offer it.

## Reuse a shopping list

A weekly list ends up with every item checked ("Completed"), and nothing starts it over: unchecking or deleting items takes one request per item, and lists can't be copied.

- `PUT /shopping-lists/{listUuid}/items/checked` with `{"checked": false}` unchecks every item, and `DELETE /shopping-lists/{listUuid}/items?checked=true` deletes the checked ones, each in one statement. Both change other people's view in the middle of their shopping, so they are for the list's editors (author, `MOD`, `ADMIN`), like adding and deleting items, not for everyone who may check.
- `POST /shopping-lists/{listUuid}/copy` makes a new list of the caller's with the same title (as "… (copy)", as memotag-pwa names memo copies), description, tags, currency (its prices are in that currency's minor unit) and items, all unchecked. An item keeps its product link only where the caller may use the product (`SYSTEM`, or their own `CUSTOM`), as `POST …/items` requires.

## Add several items at once

Typing a list of groceries means one request per item. `POST /shopping-lists/{listUuid}/items/bulk` with up to 50 items, the same fields as `POST …/items`, added in one transaction: all or none. Counting them against the 200-item limit inside that transaction, with the list row locked, also settles that race for these adds (see [Settle the two shopping races](#settle-the-two-shopping-races)).

## A category for typed items

An item added by its name alone, not picked from a product, gets no category, so it lands in "No category" every week. When `POST …/items` has a name but no `categoryUuid` or `productUuid`, the API could take the category (and unit) of the newest item with the same name, compared as names are (ignoring case and accents), on the caller's lists. That lookup needs an index on `shopping_list_items(name)`. The PWA needs no change: it shows whatever category the item gets.

## Memo history

An edit replaces the title, content and tags, and "Save mine anyway" deliberately overwrites someone else's newer version. Keeping the old versions would let anyone with access see and restore what an edit replaced.

- A `memo_versions` table (memo, version, title, content, tags, who and when), written in the same transaction that raises `memos.version`, deleted with the memo, and its editor set to null with their account. Capped per memo (the newest 50, say), so a memo edited every day doesn't grow without end.
- `GET /memos/{memoUuid}/versions` (who and when, newest first) and `GET /memos/{memoUuid}/versions/{version}` for anyone with access. Restoring needs no endpoint of its own: it is an ordinary `PATCH` with the old values and `expectedVersion`.
- Shopping lists could keep their title and description the same way.

## Live updates for open lists

An open list refetches itself and its items every 15 seconds, two requests per open list per 15 seconds, and others' checks show up to 15 seconds late. A stream that tells the app when a list changed would make both better:

- `GET /shopping-lists/{listUuid}/events` as server-sent events, sending a short "changed" message after every change to the list or its items; the app refetches on each, so the stream needs no data model of its own. Browsers' `EventSource` can't send the access token header, so the PWA would read the stream with `fetch`.
- Check the host first: Passenger has to pass a long-lived response through unbuffered, and may limit how many stay open. With more than one instance, the messages would need a shared channel (see [More than one instance](#more-than-one-instance)).

## Notifications for shared lists

Someone who shares a list doesn't know when items are added until they open it. Web Push could tell them:

- A `push_subscriptions` table (user, endpoint, keys), `POST` and `DELETE /users/me/push-subscriptions`, and VAPID keys as new settings (`.env.example` and `docs/configuration.md`, `deploy-environment.yml` and both GitHub Environments).
- Sending (the `web-push` library) after items are added to a list or a list is shared with someone, to everyone on it but the one who did it, batched so a burst of adds sends one notification. A subscription the push service reports gone (404 or 410) is deleted.

## Settle the two shopping races

Both are marked `shortcut:` and only matter when two people act in the same moment (see [shopping-lists.md](shopping-lists.md#known-limits)):

- The 200-item limit is counted before the insert (`shoppingListItem.service.ts`).
- A currency change can pass while someone prices an item (`shoppingList.repository.ts`).

Each would need a transaction that locks the list row. Worth it only if a list ever ends up over its limit, or with prices in the wrong currency.

## Dependencies

- **tsoa** is on `^7.0.0-rc.0`, which is still its `latest` release. The caret range accepts any later release candidate or 7.0.0 on the next `npm install`, without anyone choosing it. Pin `7.0.0-rc.0` exactly, and move to 7.0.0 on purpose once it is out.
- **The `effect` override** under `@prisma/config` (in `package.json`) moves `effect` from 3.20.0, which `@prisma/config` 7.10.1 still pins, to 3.22.4, past advisory GHSA-7589-6fvf-x4pw. Only the Prisma CLI's config loader uses it. Drop the override once a Prisma release ships a fixed `effect`.

## More than one instance

Rate limits are counted in memory, per process (see [auth.md](auth.md#rate-limiting)). Running more than one instance would need a shared store, such as Redis, or every instance would allow the full limit. Nothing else in the API keeps state between requests.
