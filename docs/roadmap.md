# Roadmap

Suggested next steps for the API, from what the code, its `shortcut:` comments and these docs leave open. None is planned yet; each says why it matters and what it would touch. [memotag-pwa](https://github.com/lucasdee/memotag-pwa) keeps its own, in its `docs/`.

## Delete expired refresh tokens on their own

Every refresh adds a row to `refresh_tokens`, and rows of logins that end without logging out stay after they expire, as only `POST /auth/revoke-expired-tokens` deletes them and nothing calls it (see [auth.md](auth.md#cleaning-up-expired-refresh-tokens)). An open app adds a row about every 5 minutes, so the table only grows.

- The smallest fix: delete the user's own expired tokens whenever they log in or refresh, in the same repository call (`tokenRepository`). It needs no job and no setting, and a user who never returns leaves only their last login's rows.
- Or a daily job that calls the existing `revokeExpiredTokens`. The host runs the app under Passenger, which may stop an idle process, so an in-process timer isn't reliable there; a cron job calling the endpoint or the SQL in [auth.md](auth.md#cleaning-up-expired-refresh-tokens) is.

## Relevance search and memo content

`GET /memos?q=` matches titles only, newest first. [memo-list-paging.md](memo-list-paging.md#later-relevance-search) plans the next step: a `FULLTEXT` index on `memos(title, content)`, `sort=relevance`, and a cursor of its own. Shopping lists could follow the same way for their titles and item names. memotag-pwa's search would then offer it.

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
