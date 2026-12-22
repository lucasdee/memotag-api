# Endpoints

What each endpoint does, who may call it, and the rules behind it. Signing in, refreshing, logging out, changing your password and the password policy are in [auth.md](auth.md), the error codes in [error-codes.md](error-codes.md), and the health checks in [deployment.md](deployment.md#health-checks-and-shutdown). The running app serves the OpenAPI spec as Swagger UI at `/docs` (outside production), and `generated/api.ts` has its types.

## Conventions

What holds for every endpoint below, unless it says otherwise:

- **Access token.** Every endpoint needs `Authorization: Bearer <access token>`, except `POST /auth/register`, `/auth/login`, `/auth/verify-email`, `/auth/verify-email/resend`, `/auth/refresh` and `/auth/logout` (the last two take the refresh cookie), `GET /settings`, and the health checks.
- **Uuids, never ids.** Users, memos, lists, items, categories and products are identified by their uuid; numeric database ids are never returned. Uuids in requests are accepted in either case, and responses always give them in lowercase.
- **Two kinds of paging.** The memo and list lists use an opaque cursor (`limit`, then `cursor` set to the previous page's `nextCursor`), as they change while someone scrolls through them. Users, roles and products use `limit` and `offset`. `limit` is 1–50, 20 by default.
- **Creating and sharing.** Memos and lists are created with `POST …/create` and shared with `POST …/assign`; categories and products with a plain `POST` on their collection.
- **`PATCH` changes what is sent.** Fields left out stay as they are, `null` removes an optional field, and an unknown field is a 422. `PUT` sets one thing as a whole: a role, the category order, a list's currency, an item's checked state.
- **Edits of shared content name their version.** Memo and list edits send `expectedVersion`, and get 409 if someone changed the item since.
- **Hidden looks like missing.** A memo or list you have no access to gets the same 403 as one that doesn't exist, and another user's own product the same 404, so nobody can probe which ones exist.
- **Searches ignore case and accents**, apart from letters that don't decompose into a letter and an accent: `ł` only matches `ł` and `Ł`.
- **Errors** are `{ code, message }`, with `details` for a 422: see [error-codes.md](error-codes.md).

## Sharing and permissions

A memo is shared by assigning users to it, each with a role on that memo: `USER`, `MOD` or `ADMIN`. The role is separate from the user's global role. Whoever creates a memo is its author and is assigned as its `ADMIN`. What a user may do with a memo:

| Action                       | Author        | ADMIN    | MOD            | USER |
| ---------------------------- | ------------- | -------- | -------------- | ---- |
| Read                         | yes           | yes      | yes            | yes  |
| See who it's shared with     | yes           | yes      | yes            | yes  |
| Edit title, content and tags | yes           | yes      | yes            | no   |
| Delete                       | yes           | yes      | no             | no   |
| Assign other users           | by their role | any role | only as `USER` | no   |
| Remove others' assignments   | by their role | any      | `USER` ones    | no   |

The author's right to edit and delete doesn't depend on their role, so they keep it even if that role is lowered. Assigning and removing assignments depend on the role alone, with these exceptions: anyone can remove their own assignment (leave the memo), and the assignments they made as long as their role is at least as high as the assignee's. The author's assignment can't be removed, not even by the author, so the memo always stays in their list.

## Memos

- `GET /memos` lists the memos assigned to you, including your own, with your role on each, newest first, one page at a time. The response is `{ items, nextCursor }`: `limit` sets the page size (1–50, 20 by default), and for the next page you pass `nextCursor` back as `cursor`, with the same filters; it is `null` on the last page. The cursor is opaque: send it back unchanged, as its format may change. Filter by tags with `?tags=a&tags=b` (up to 10 tags). `match=all`, the default, returns memos carrying every given tag; `match=any` returns memos carrying at least one. Search titles with `?q=` (1–128 characters): it returns memos whose title contains it, ignoring case and accents (but `ł` only matches `ł`), still newest first, and combines with the tag filter. (Before paging, this endpoint returned a plain array of every memo.) How the paging works and why, the index the list is read from, the search, and what to do later (relevance search) are in [memo-list-paging.md](memo-list-paging.md).
- `POST /memos/create` creates a memo from `title`, `content` and optional `tags`, and returns it with 201.
- `GET /memos/{memoUuid}` returns your assignment to one memo, with the memo.
- `PATCH /memos/{memoUuid}` changes a memo's `title`, `content` and `tags`, and returns the memo with its `version` raised by one. Fields left out stay as they are. Tags you send replace all current ones, and `tags: []` removes them all. Send the `version` your changes were made to as `expectedVersion`: if someone changed the memo since, nothing is saved and it returns 409 `MEMO_CHANGED`. Without `expectedVersion`, the last edit wins. A body with no changes saves nothing and keeps the version (with `expectedVersion`, it still answers 409 for another version).
- `DELETE /memos/{memoUuid}` deletes a memo for everyone it is assigned to and returns 204. Its assignments and tag links are deleted with it; the tags themselves stay, as other memos may use them.
- `GET /memos/{memoUuid}/assignments` lists everyone a memo is assigned to, oldest assignment first (so the author usually comes first). Each entry has the assignee's `userUuid`, `username`, `displayName` and `role` on the memo, `assignedAt`, and the same three fields for whoever assigned them (`assignedByUuid`, `assignedByUsername`, `assignedByDisplayName`). Email addresses and global roles are never included.
- `DELETE /memos/{memoUuid}/assignments/{userUuid}` removes a user's assignment to a memo and returns 204. The memo then no longer shows up in their list, and they lose access to it. Removing the author returns 403. It returns 404 if the user isn't assigned to the memo.
- `POST /memos/assign` assigns a memo to another user, given `memoUuid`, `userUuid` and an optional `role` (`USER` by default), and returns 201. It returns 404 if the user doesn't exist or hasn't confirmed their email address yet, and 409 if they are already assigned.

A memo in a response has `uuid`, `title`, `content`, `authorUuid`, `authorUsername`, `authorDisplayName` (null if the author has none), `createdAt`, `updatedAt` (when it was last edited; `createdAt` if never), `updatedByUuid`, `updatedByUsername` and `updatedByDisplayName` (who made that edit; null if no one has edited it, or their account has been deleted since), `version` (1 for a new memo, raised by every edit; sharing doesn't change it) and `tags`. Tags are stored lowercased and returned sorted.

A memo you have no access to gets the same 403 `MEMO_NO_ACCESS` as one that doesn't exist, so the API doesn't reveal which memos exist. An action your role doesn't allow also gets 403, with a code and a message saying who may do it. Invalid bodies and query parameters, including unknown fields, get 422 `VALIDATION_FAILED` with `details` (see [error-codes.md](error-codes.md)).

## Tags

- `GET /tags` lists the tags on the memos assigned to you, sorted by name, each with how many of those memos carry it. `GET /tags/shopping-lists` does the same for your shopping lists, as `listCount`.

## Users

- `GET /users/me` returns your profile, with the `currency` your new shopping lists are in (an ISO 4217 code; `USD` for a new account).
- `GET /users/me/overview` returns what a client shows first: how many memos and shopping lists are assigned to you, your own included (`memoCount`, `shoppingListCount`), and the 5 of each that were edited last, by anyone, last edited first. Both are summaries: `recentMemos` have a `uuid`, `title` and `updatedAt`, and `recentShoppingLists` a `uuid`, `title`, `itemCount`, `checkedCount` and `completed`. Adding, editing or checking an item moves its list up too, though it leaves the list's own `updatedAt`; deleting one doesn't, as nothing records when.
- `PATCH /users/me` changes your `displayName` (stored trimmed; `null` or only spaces removes it) or your `currency` (three capitals that the runtime's `Intl` knows, or 422), and returns your profile. Lists you already have keep their currency.
- `DELETE /users/me` deletes your account and returns 204. It needs your current password as `{"password": "..."}`; a wrong one returns 403 and deletes nothing. Deleted with the account:
  - the memos and shopping lists you wrote, for everyone they are assigned to, with their assignments and tag links,
  - the assignments you made to other users' memos and lists, and your own assignments to them,
  - your own (`CUSTOM`) products,
  - all your sessions, and the response clears the refresh cookie.

  Tags stay, and so do other users' memos and lists you edited and the items you added or checked on them, which no longer name you. Access tokens already issued keep passing authentication until they expire, but no longer find the account: `GET /users/me` returns 404. The endpoint is rate-limited per client IP like login, with its own count.

- `GET /users` lists other users, sorted by username ignoring case (names that differ only in case are ordered by their exact spelling), for example to pick whom to assign a memo to. It returns only their uuid, username and display name, and never lists you, nor accounts whose email address isn't confirmed yet (see [auth.md](auth.md#confirming-email-addresses)). `search` matches the username or display name, ignoring case and accents: `alice` also finds `Ålice`. `limit` (1–50, 20 by default) and `offset` page through the results.

## Global roles

Every user has a global role, `USER`, `MOD` or `ADMIN` (`USER` for new accounts), returned as `role` by `GET /users/me`. It is separate from the roles on memos. Global `ADMIN`s change roles with the endpoints below; anyone else gets 403 `ROLES_ADMIN_ONLY`. The first admin has to be set in the database (see [deployment.md](deployment.md#first-deployment)). Roles are read from the database on every request that checks them, so a change takes effect at once, without logging in again.

- `GET /users/roles` lists users with their global roles (uuid, username, display name and role, no email address), sorted by username like `GET /users`. Without `search` it lists only the `MOD`s and `ADMIN`s, you included; with `search`, every user whose username or display name contains it, ignoring case and accents. `limit` (1–50, 20 by default) and `offset` page through the results.
- `PUT /users/{userUuid}/role` gives a user another role, as `{"role": "MOD"}`, and returns the user with it. Admins may change their own role too, but the last `ADMIN` can't be given another one (409 `LAST_ADMIN`), so there is always someone who can manage the system. An unknown user is 404 `USER_NOT_FOUND`.

## Shopping lists

Shopping lists are shared and tagged like memos, by the same rules: whoever creates one is its author and its `ADMIN`, and the table under [Sharing and permissions](#sharing-and-permissions) says what each role may do with it (read it for "list" instead of "memo"). Someone without access to a list gets the same 403 `SHOPPING_LIST_NO_ACCESS` as for a list that doesn't exist. Every endpoint needs an access token. A list has a `title` (3–128 characters), a `description` in markdown (optional, empty when there is none, at most 21845 characters), `tags`, a `currency` (its prices' ISO 4217 code: its author's default when it was created), and the same author, `updatedBy*` and `version` fields as a memo, plus `itemCount`, `checkedCount`, `completed` (every item checked; a list without items isn't completed) and `totalMinor`, what its priced items cost together (null if none has a price).

- `GET /shopping-lists` lists the lists assigned to you, newest first, a page at a time, with the same `tags`, `match`, `q`, `limit` and `cursor` as `GET /memos`; `q` matches the title or the name of any of the list's items.
- `POST /shopping-lists/create` creates one, `{"title": "Weekend shopping", "description": "…", "tags": ["party"]}` (201).
- `GET /shopping-lists/{listUuid}` returns your assignment to it, with the list.
- `PATCH /shopping-lists/{listUuid}` changes the title, description and tags, with `expectedVersion` as for memos (409 `SHOPPING_LIST_CHANGED`). Its author, `ADMIN`s and `MOD`s may; others get 403 `SHOPPING_LIST_EDIT_FORBIDDEN`.
- `PUT /shopping-lists/{listUuid}/currency`, `{"currency": "EUR"}`, sets the currency of its prices while none of its items has one: as prices are kept in the minor unit, they would change their worth (409 `SHOPPING_LIST_CURRENCY_LOCKED`). Setting the currency it has always succeeds. The same users may as for `PATCH`; it doesn't raise the `version`.
- `DELETE /shopping-lists/{listUuid}` deletes it for everyone (204). Its author and `ADMIN`s may; others get 403 `SHOPPING_LIST_DELETE_FORBIDDEN`.
- `POST /shopping-lists/assign`, `{"listUuid": "…", "userUuid": "…", "role": "USER"}`, shares it (201). `ADMIN`s may give any role, `MOD`s only `USER` (403 `SHOPPING_LIST_ASSIGN_FORBIDDEN` or `SHOPPING_LIST_ROLE_NOT_ASSIGNABLE`). A second assignment is 409 `SHOPPING_LIST_ALREADY_ASSIGNED`, an unknown user, or one whose email address isn't confirmed yet, 404 `USER_NOT_FOUND`.
- `GET /shopping-lists/{listUuid}/assignments` lists everyone it is shared with, oldest assignment first.
- `DELETE /shopping-lists/{listUuid}/assignments/{userUuid}` removes an assignment, by the memo rules (204): 403 `SHOPPING_LIST_AUTHOR_NOT_REMOVABLE` or `SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN`, 404 `SHOPPING_LIST_NOT_ASSIGNED`.

### Items

An item has a `name` (1–64 characters, stored trimmed), a `quantity` (0.01–9999.99, at most 2 decimals; 1 unless set) of a `unit` (`PIECE`, the default, `KG`, `L`, `PACK` or `M`), and optionally a `description` (up to 256), a `variant` (up to 32, such as a size), a `unitPriceMinor`, the price of one unit in the minor unit of the list's currency (grosze for PLN), and a `categoryUuid`. An item costs `quantity × unitPriceMinor`, rounded half up to the minor unit; a list's `totalMinor` adds these up. Picked from a product, it keeps its own copy of the name, category and unit, the variant chosen (free text, which needn't be one of the product's), and a `productUuid` link with its `source` (`SYSTEM` or `CUSTOM`); renaming or deleting the product never changes the list, and deleting it only clears the link. Checking or editing items doesn't change the list's `version`, so it never blocks an edit of the title.

- `GET /shopping-lists/{listUuid}/items` lists the items, oldest first, for anyone with access to the list.
- `POST /shopping-lists/{listUuid}/items` adds one (201): `{"name": "Milk", "variant": "3.2 %", "quantity": 2, "unit": "L", "unitPriceMinor": 399, "categoryUuid": "…", "productUuid": "…"}`. `productUuid` must be a `SYSTEM` product or one of yours: anyone else's is 404 `PRODUCT_NOT_FOUND`, like an unknown category (404 `CATEGORY_NOT_FOUND`). A list has at most 200 items (409 `SHOPPING_LIST_FULL`).
- `PATCH /shopping-lists/{listUuid}/items/{itemUuid}` changes an item; `null` removes an optional field (not `quantity` or `unit`, which every item has). The last change wins. `DELETE` deletes it (204).
- Adding, changing and deleting items is for the list's author, `ADMIN`s and `MOD`s (403 `SHOPPING_LIST_EDIT_FORBIDDEN`). An item the list doesn't have is 404 `SHOPPING_LIST_ITEM_NOT_FOUND`.
- `PUT /shopping-lists/{listUuid}/items/{itemUuid}/checked`, `{"checked": true}`, checks or unchecks an item, which anyone with access to the list may. It sets the state sent, not the opposite, so two people checking the same item at once don't undo each other, and the item keeps `checkedBy*` and `checkedAt` of whoever checked it first.

## Shopping catalog

The categories that shopping lists group their items by, and the products their items are picked from. Every endpoint needs an access token. Names are stored trimmed, are at most 64 characters long, and are unique ignoring case and accents (`Café` and `cafe` clash), among the categories, among the `SYSTEM` products, and among each user's own products.

### Categories

Categories are the same for everyone, in an order that global `MOD`s and `ADMIN`s set, like the aisles of a shop. Anyone may list them; changing them needs the global role `MOD` or `ADMIN` (403 `CATALOG_MOD_ONLY` otherwise).

- `GET /shopping-categories` lists them in their order, as `{ uuid, name, icon }`. `icon` is null or one of a fixed set of keys, such as `DAIRY` (the `CategoryIcon` schema lists them all), each a drawing the PWA has.
- `POST /shopping-categories` adds one, `{"name": "Dairy", "icon": "DAIRY"}` (`icon` optional), after all the others (201). A name taken is 409 `CATEGORY_NAME_TAKEN`, an unknown icon 422.
- `PATCH /shopping-categories/{categoryUuid}` changes the name or the icon (`null` removes it); `DELETE` deletes one (204), and its products stay, without a category. An unknown category is 404 `CATEGORY_NOT_FOUND`.
- `PUT /shopping-categories/order` sets the order, `{"uuids": [...]}` with every category's uuid once, and returns the categories in it. If a category was added or deleted since the caller loaded them, nothing changes (409 `CATEGORY_ORDER_CHANGED`); a uuid listed twice is 422.

### Products

Products are what a user picks for a shopping list: `SYSTEM` ones, which everyone sees and global `MOD`s and `ADMIN`s manage, and each user's own `CUSTOM` ones, which only they see and manage. A product has a `name`, the `categoryUuid` it goes in by default (or null), the `unit` its items start with (`PIECE` unless set), its `variants` with an optional `defaultVariant`, and its `source`. Variants are labels such as sizes (`["35 l", "60 l", "120 l"]`), offered in their order when the product is picked: at most 20, each 1–32 characters, stored trimmed, with duplicates (ignoring case) merged. The default is one of them, offered first, or null; a default that isn't one of the variants is 422.

- `GET /products` lists products by name, `SYSTEM` before `CUSTOM` for equal names: `source=all` (the default) the `SYSTEM` ones and yours, `system` or `mine` only one of them. Nobody else's `CUSTOM` products are ever listed. `search` matches part of the name, ignoring case and accents. `limit` (1–50, 20 by default) and `offset` page through the results.
- `POST /products` adds one, `{"name": "Bin bags", "categoryUuid": "…", "unit": "PACK", "variants": ["35 l", "60 l"], "defaultVariant": "60 l", "source": "CUSTOM"}` (201). `SYSTEM` needs the global role `MOD` or `ADMIN` (403 `CATALOG_MOD_ONLY`). A name taken is 409 `PRODUCT_NAME_TAKEN`, an unknown category 404 `CATEGORY_NOT_FOUND`.
- `PATCH /products/{productUuid}` changes the name, the unit, the category (`null` removes it) or the variants: `variants` replaces them, and removes the default if its variant is gone; `defaultVariant` must be one of the variants, sent or kept (`null` removes it); `DELETE` deletes the product (204). A `SYSTEM` product needs the global role `MOD` or `ADMIN`; a `CUSTOM` one is only found by its owner: for anyone else it is 404 `PRODUCT_NOT_FOUND`, like a product that doesn't exist.

## System settings

Only global `ADMIN`s (see [Global roles](#global-roles)) may change the system settings.

- `GET /settings` returns the system settings. It needs no access token, so that a client can tell before anyone logs in whether registration is open.
- `PATCH /settings` changes them and returns them all. It needs the access token of a global `ADMIN`; anyone else gets 403 `SETTINGS_ADMIN_ONLY`. Settings left out stay as they are.

| Setting                     | Default | Meaning                                                                                                                                                                                                                   |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registrationEnabled`       | `true`  | Whether `POST /auth/register` creates accounts. Turning it off doesn't affect existing users.                                                                                                                             |
| `emailVerificationRequired` | `false` | Whether new accounts must confirm their email address with an emailed code before they can log in (see [auth.md](auth.md#confirming-email-addresses)). Turning it off confirms the accounts still waiting for their code. |

The settings are one row of the `system_settings` table, which a migration creates; without it every setting has its default.
