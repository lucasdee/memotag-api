# Memo list paging

`GET /memos` returns the memos assigned to the caller a page at a time, newest first. This document explains how the paging works and why, and what to do later: search, and an index if the list gets slow. The endpoint itself (its parameters and response) is described in the README's memo endpoints section.

The paging exists for [memotag-pwa](https://github.com/lucasdee/memotag-pwa), whose memo list loads more as you scroll.

## How it works

- The response is `MemoPage`: `{ items, nextCursor }`. `limit` sets the page size (1–50, 20 by default), and `cursor` is the previous page's `nextCursor`, passed back unchanged. `nextCursor` is `null` on the last page.
- The order is `memo.createdAt desc`, then `memo.uuid desc`. The uuid breaks ties between memos created in the same millisecond, so the order is total and pages never overlap.
- The service asks the repository for `limit + 1` rows. The extra row only tells it whether another page follows, so a client never makes a request that comes back empty.
- The code: `src/utils/memoCursor.ts` (the cursor), `MemoService.listUserMemos` (limit + 1 and `nextCursor`), `MemoRepository.listUserMemos` (`orderBy`, and `afterWhere` for the cursor).

## Why keyset paging, not offset

`GET /users` pages with `limit` and `offset`, which is simple. The memo list doesn't, because memos are added and removed while someone scrolls through them:

- A memo created (or shared with the user) between two page loads shifts every offset by one. The next page would then repeat the last memo of the previous one.
- A memo deleted or left in between shifts them the other way, so the next page would skip one memo.

A keyset cursor names a position in the order instead, "after this `createdAt` and uuid". The next page starts after that position, whatever changed before it.

## Why the cursor is opaque

The cursor is base64url of JSON: `{ "s": "newest", "c": "<createdAt ISO>", "u": "<uuid>" }`. Clients must not build or read it; the API docs say so.

- **Room for search.** `s` names the order. A later relevance-ranked search needs a different position, a score and a uuid. An opaque cursor can carry that without changing the contract, and `decodeMemoCursor` refuses a cursor from another order.
- **Not signed, on purpose.** Every list is filtered by the caller's id on the server, so a made-up cursor can only move where the caller's own list starts. It can't reach anyone else's memos.
- **Strict decoding.** `decodeMemoCursor` checks the base64, the JSON, `s`, an ISO date that round-trips exactly, and a lowercase uuid. Anything else is a 422 `VALIDATION_FAILED` with `details.cursor`, keyed like tsoa's own query parameter errors, never a 500. `@maxLength cursor 256` keeps oversized input away from the decoder.
- **No internal ids.** The tie-break is the memo's uuid, not its numeric id. The cursor is readable, and numeric ids must never leave the API.

## Later: search by title or tags

This fits the current design as it is.

- Tags already work with the cursor: `tagWhere` and `afterWhere` are combined under `AND`.
- Title search is one more `AND` condition in the `where` clause, for example `memo.title contains`. The results stay newest first, so the same `s: "newest"` cursor pages them.
- Use one `q` parameter plus a `sort` parameter (`newest` by default, `relevance` later), not separate `title` and `q` parameters.
- **To check then:** the `memos.title` column's collation (does matching ignore case and accents?). Also escape `%` and `_` in the user's term so they match literally, as user search does with `likeContaining`.
- **The cursor isn't tied to the filter** in `newest` mode. A cursor reused with another filter only cuts the list off at a date, which is harmless.

## Later: relevance search

- Add a `FULLTEXT` index on `memos(title, content)` (a migration), and `q` with `sort=relevance` on `GET /memos`.
- Order by the `MATCH … AGAINST` score desc, then uuid desc.
- The cursor becomes `{ s: "relevance", q: <hash of q>, score, u }`. A cursor used with another `q` is a 422.
- **Expect some drift.** InnoDB's relevance scores depend on statistics for the whole table, so they can change between two page loads. A memo may then repeat or be skipped at a page boundary. Accept that, and have clients de-duplicate by uuid.

## Later: an index for the list's sort (only when measured as slow)

### Today

A page reads all of the user's N assignments, through the foreign-key index on `memos_on_users.userId`. It joins each one to `memos` by primary key, sorts them in memory by `createdAt, uuid` (a filesort), then returns the first `limit + 1`.

- Every page costs about N, whatever `limit` is: the database can't know which memos are newest without reading them all.
- Only N matters, the number of memos assigned to one user. Other users' memos are never read.
- At hundreds of memos per user this takes well under a millisecond. At about 1,000 it takes a few milliseconds, and at 10,000 or more, tens of milliseconds. These are estimates, not measurements.

### When to act

When any user gets near about 1,000 memos, or when slow `GET /memos` requests show up. Check first with `EXPLAIN ANALYZE` on the SQL Prisma generates.

### The fix: copy the sort key onto the assignment

**Status:** step 1 is done. Assignments have nullable `memoCreatedAt` and `memoUuid`, which are backfilled and set with every new assignment, but nothing reads them yet. Step 2 is still to do: fill in the rows the deploy gap missed, make the columns `NOT NULL`, add the index, and sort by them.

The list is filtered by a column of `memos_on_users` (`userId`) and sorted by columns of `memos`. One index can't span two tables, so copy the sort key onto the assignment:

```prisma
model MemoOnUser {
  …
  memoCreatedAt DateTime
  memoUuid      String   @db.Char(36)
  @@index([userId, memoCreatedAt(sort: Desc), memoUuid(sort: Desc)])
}
```

- A page is then one range read of that index: exactly `limit + 1` entries, with no sort, whatever N is.
- `MemoRepository.listUserMemos` orders by the new columns and `afterWhere` compares them. `createMemo` and `assignMemoToUser` fill them in.
- A memo's `createdAt` and `uuid` never change, so the copies can't go stale.
- The cursor format, the API contract and the PWA don't change.
- **Deploy in two steps.** Migrations run while the previous release still serves requests, and it would insert assignments without the new columns. So first add them nullable and backfill them; then, once the new code is live, a second migration makes them `NOT NULL`.
- **Costs:** duplicated data, a slightly larger table and index (about 50 bytes per assignment), and a tag filter that still checks tags memo by memo (though it can stop at `limit + 1` matches).
- **Size:** about 1–2 small PRs, half a day. The db tests check that the copies are filled, that the backfill works, and that paging still passes; `migrations.db.test.ts` checks the schema.

### Not chosen: an index on `memos(createdAt, uuid)` alone

It's one line, with no code change. The database could walk all memos newest first and check each one for an assignment to the user. That is fast for a user who can see most memos, and slow for a user who can see few, because it reads everyone else's memos to find theirs. The optimizer chooses the plan by its own estimates, so the gain isn't guaranteed.
