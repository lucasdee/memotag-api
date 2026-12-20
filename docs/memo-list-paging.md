# Memo list paging

`GET /memos` returns the memos assigned to the caller a page at a time, newest first. This document explains how the paging works and why, the search by title and tags, the index the list is read from, and what to do later: relevance search. The endpoint itself (its parameters and response) is described in [endpoints.md](endpoints.md#memos).

The paging exists for [memotag-pwa](https://github.com/lucasdee/memotag-pwa), whose memo list loads more as you scroll.

## How it works

- The response is `MemoPage`: `{ items, nextCursor }`. `limit` sets the page size (1–50, 20 by default), and `cursor` is the previous page's `nextCursor`, passed back unchanged. `nextCursor` is `null` on the last page.
- The order is `memo.createdAt desc`, then `memo.uuid desc`. The uuid breaks ties between memos created in the same millisecond, so the order is total and pages never overlap.
- The service asks the repository for `limit + 1` rows. The extra row only tells it whether another page follows, so a client never makes a request that comes back empty.
- The code: `src/utils/listCursor.ts` (the cursor), `MemoService.listUserMemos` (limit + 1 and `nextCursor`), `MemoRepository.listUserMemos` (`orderBy`, and `afterWhere` for the cursor, both on the assignment's copies of the sort key; see [the index](#the-index-for-the-lists-sort)).

## Why keyset paging, not offset

`GET /users` pages with `limit` and `offset`, which is simple. The memo list doesn't, because memos are added and removed while someone scrolls through them:

- A memo created (or shared with the user) between two page loads shifts every offset by one. The next page would then repeat the last memo of the previous one.
- A memo deleted or left in between shifts them the other way, so the next page would skip one memo.

A keyset cursor names a position in the order instead, "after this `createdAt` and uuid". The next page starts after that position, whatever changed before it.

## Why the cursor is opaque

The cursor is base64url of JSON: `{ "s": "newest", "c": "<createdAt ISO>", "u": "<uuid>" }`. Clients must not build or read it; the API docs say so.

- **Room for search.** `s` names the order. A later relevance-ranked search needs a different position, a score and a uuid. An opaque cursor can carry that without changing the contract, and `decodeListCursor` refuses a cursor from another order.
- **Not signed, on purpose.** Every list is filtered by the caller's id on the server, so a made-up cursor can only move where the caller's own list starts. It can't reach anyone else's memos.
- **Strict decoding.** `decodeListCursor` checks the base64, the JSON, `s`, an ISO date that round-trips exactly, and a lowercase uuid. Anything else is a 422 `VALIDATION_FAILED` with `details.cursor`, keyed like tsoa's own query parameter errors, never a 500. `@maxLength cursor 256` keeps oversized input away from the decoder.
- **No internal ids.** The tie-break is the memo's uuid, not its numeric id. The cursor is readable, and numeric ids must never leave the API.

## Search by title or tags

- `tags` (with `match`) and `q` (the title contains it) are conditions under the same `AND` as the cursor: `tagWhere`, `titleWhere` and `afterWhere` in `MemoRepository.listUserMemos`. The results stay newest first, so the same `s: "newest"` cursor pages them.
- `q` is a Prisma `title: { contains }`. The `memos` table is `utf8mb4_unicode_ci`, so it ignores case and accents without a raw query (user search needs one, as `users` is binary). Letters that don't decompose into a base letter and an accent are letters of their own there: `ł` matches only `ł` and `Ł`, not `l`.
- Prisma does **not** escape `%`, `_` and `\` in `contains`, so `titleWhere` escapes them (`escapeLike`, shared with user search), and they match literally; `memos.db.test.ts` checks it.
- `q` is one parameter, so a `sort` parameter (`newest` by default, `relevance` later) can join it without a second search parameter.
- **The cursor isn't tied to the filter** in `newest` mode. A cursor reused with another filter only cuts the list off at a date, which is harmless. Clients start from the first page when the filter changes.

## Later: relevance search

- Add a `FULLTEXT` index on `memos(title, content)` (a migration), and `q` with `sort=relevance` on `GET /memos`.
- Order by the `MATCH … AGAINST` score desc, then uuid desc.
- The cursor becomes `{ s: "relevance", q: <hash of q>, score, u }`. A cursor used with another `q` is a 422.
- **Expect some drift.** InnoDB's relevance scores depend on statistics for the whole table, so they can change between two page loads. A memo may then repeat or be skipped at a page boundary. Accept that, and have clients de-duplicate by uuid.

## The index for the list's sort

### The problem it solves

The list is filtered by a column of `memos_on_users` (`userId`) and was sorted by columns of `memos` (`createdAt`, `uuid`). One index can't span two tables. So every page read all of the user's N assignments, joined each one to its memo, and sorted them in memory (a filesort) before returning the first `limit + 1`. Every page cost about N, whatever `limit` was.

### How it works

Each assignment keeps copies of its memo's `createdAt` and `uuid` (`memoCreatedAt`, `memoUuid`), indexed with the user:

```prisma
model MemoOnUser {
  …
  memoCreatedAt DateTime
  memoUuid      String   @db.Char(36)
  @@index([userId, memoCreatedAt, memoUuid])
}
```

- `MemoRepository.listUserMemos` orders by `memoCreatedAt desc, memoUuid desc`, and `afterWhere` compares the cursor with the copies. A page is a backward range read of that index: `limit + 1` entries, with no sort, whatever N is. MySQL reads an ascending index backwards for a descending order (`EXPLAIN` says `Backward index scan`), so the index needs no `DESC`.
- The copies hold the same values as the memo, so the order, the cursor format, the API contract and the PWA are what they were before the index.
- A memo's `createdAt` and `uuid` never change, so the copies can't go stale.
- **Every place that creates an assignment sets them.** `createMemo` sets the memo's uuid, `createdAt` and `updatedAt` itself, so the author's assignment can copy them. `assignMemoToUser` reads them from the memo, and returns null if the memo no longer exists (the service answers 403 `MEMO_NO_ACCESS`).
- **Tests** that change a memo's creation time use `setMemoCreatedAt` (`src/__test__/helpers/test-db.ts`), which moves the copies with it.
- The tag filter and the title search still check each memo row by row along the index, stopping at `limit + 1` matches. A rare tag or term in a long list can still read many rows. No B-tree index can serve `contains`; the `FULLTEXT` index of a relevance search would.
- Cost: about 50 bytes per assignment for the copies and the index.

### How it was deployed

Migrations run while the previous release still serves requests, so this took two steps:

1. `20261212120000_assignment_memo_sort_key` added the columns nullable and backfilled them, and that release set them on every new assignment. Nothing read them yet.
2. `20261212180000_memo_list_sort_index` filled in the assignments created while step 1's migration ran, made the columns `NOT NULL`, added the index, and its release sorts the list by them.

A change of the same kind (a new required copy, or another order) needs the same two steps.

### Not chosen: an index on `memos(createdAt, uuid)` alone

It's one line, with no code change. The database could walk all memos newest first and check each one for an assignment to the user. That is fast for a user who can see most memos, and slow for a user who can see few, because it reads everyone else's memos to find theirs. The optimizer chooses the plan by its own estimates, so the gain isn't guaranteed.
