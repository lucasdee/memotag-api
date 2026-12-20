# Shopping lists

Shopping lists, their items and the catalog they are picked from. This document explains how they are built and why, how their migrations were deployed, the limits that are known and accepted, and what we learned. The endpoints themselves are in [endpoints.md](endpoints.md#shopping-lists).

The lists exist for [memotag-pwa](https://github.com/lucasdee/memotag-pwa), where several people share a list and check items off in a shop.

## How lists are built

- **Their own entity, not a kind of memo.** The owner chose that. They are still shared, tagged and listed exactly like memos, and reuse the memo code for it: the permission rules in `services/sharing.ts` (who may edit, delete, assign which role, remove whom), the tag helpers (`utils/tags.ts`, `repositories/tags.ts`) and the newest-first cursor (`utils/listCursor.ts`). A refactor moved them out of the memo code first, so a later change to who may do what is made once.
- **Their own error codes.** Every refusal is a `SHOPPING_LIST_*` code rather than the memo one, as the memo codes' messages say "memo" and clients word errors by their code.
- **The same paging as memos.** An assignment keeps copies of its list's `createdAt` and `uuid` (`listCreatedAt`, `listUuid`), so a user's lists are read newest first from an index of their assignments, as [memo-list-paging.md](memo-list-paging.md#the-index-for-the-lists-sort) describes for memos.
- **The same edit check as memos.** An edit names the `version` it was made to, and the conditional update that raises the version refuses another one (409 `SHOPPING_LIST_CHANGED`).

## Items

- **An item keeps its own copy** of the name, category and unit it was picked with, and of the variant chosen, and a link to the product. Renaming or deleting a product never changes a list. Deleting a product, a category, or a user who added or checked an item only clears that link (`SET NULL`); deleting a list deletes its items.
- **Items never raise the list's version.** Only the title, description and tags do, so checking milk never blocks someone editing the title.
- **Checking sets the state sent**, `{ "checked": true }`, never a toggle. `ShoppingListItemRepository.setChecked` is a conditional `updateMany` on the opposite state: two people checking the same item at once both get a checked item, and it keeps who checked it first.
- **Counts and totals come from one raw query per page** (`ShoppingListItemRepository.countsByList`): `itemCount`, `checkedCount` and `totalMinor` for every list on the page. Prisma counts a relation only once per query, and a filtered count of checked items would need a second one per list.

## Prices and currency

- **A quantity is a number** with up to 2 decimals (0.01–9999.99) of a unit (`PIECE`, `KG`, `L`, `PACK`, `M`). The column is `amount` (`DECIMAL(6,2)`), because `quantity` still held the old free text when it was added; the API calls it `quantity`.
- **More than 2 decimals is a 422.** tsoa can't limit decimals, and the column would round them silently, so `normalizeQuantity` in the service refuses them.
- **Prices are whole numbers of the currency's minor unit** (`unitPriceMinor`, the price of one unit), so nothing is stored rounded. An item costs `ROUND(amount × unitPriceMinor)`, half up, per item, and a list's `totalMinor` adds those up. The quantity limits keep `quantity × price` within safe integers. memotag-pwa computes the same totals for what it shows, so the rounding and the limits change in both repos together.
- **Each list has its own currency**, its author's default (`users.currency`, `USD` for new accounts) when it is created. As prices are kept in the minor unit, changing the currency would change what they are worth, so `PUT /shopping-lists/{uuid}/currency` only works while no item has a price. `ShoppingListRepository.setCurrency` puts that condition in the update itself.

## The catalog

- **Categories are ordered by MODs** like the aisles of a shop. `PUT /shopping-categories/order` takes every category's uuid once. It locks the categories (`SELECT … FOR UPDATE`) while it compares and saves them, so a category added or deleted meanwhile gets 409 `CATEGORY_ORDER_CHANGED` instead of being placed silently.
- **A category's icon is a key, not a picture.** `shopping_categories.icon` is an `ENUM` of the drawings the PWA bundles (`CategoryIcon`), so the API stores and checks no SVG, which could carry scripts, and the icons work offline and take the theme's colours. A new icon needs both: a value added to the enum here, with a migration, and its drawing in the PWA.
- **`SYSTEM` and `CUSTOM` products are two tables**, `system_products` and `user_products`. In one table, a unique `(userId, name)` with a `NULL` user id for `SYSTEM` products wouldn't keep their names unique, as unique indexes treat every `NULL` as different.
- **One raw `UNION ALL` query** searches both tables, so a page is cut from the merged order (by name, `SYSTEM` first), not from each table on its own.
- **Variants are labels in a JSON column** of each product table (`variants`, with `defaultVariant` beside it). They have no identity of their own: an item copies the label it was picked as, like the name. A table of them would take two (one per product table, as for the products themselves), and the search's one query would need to gather them per product.
- **The default variant is one of the variants.** A PATCH that sends only one of the two is checked against the other as stored, and removing the default's variant removes the default. That check reads before it writes, so two PATCHes at the same moment could leave a default outside the list; the API only reports a default while it is one of the variants, so clients never see one.
- **Names are unique ignoring case and accents** through the tables' `utf8mb4_unicode_ci` and their unique indexes. A clash is caught on the index (409 `CATEGORY_NAME_TAKEN`, `PRODUCT_NAME_TAKEN`), never checked first.

## How it was deployed

Migrations run while the previous release still serves requests (see [database.md](database.md#migrations-and-releases)), so two changes took two releases each:

1. **Numeric quantities and unit prices.** `20261218120000_item_quantity_units` added `amount`, `unit` and `unitPriceMinor` beside the old free-text `quantity` and whole-item `priceMinor`, which the running release still wrote. Old prices became the price of 1 piece, which keeps every total, and old free-text quantities moved in front of the item's note. Once that release was in production, `20261218160000_drop_old_item_columns` dropped the old columns.
2. **A currency per list.** At first the currency was one system setting, so changing it relabelled every stored price: 7,99 zł became 799 yen. `20261218200000_list_and_user_currency` gave every user and list the current system currency, so nothing anyone saw changed. `20261218220000_drop_system_currency` then dropped the setting, creating the settings row first: the release before it names the column in every `INSERT` (Prisma writes the schema's defaults), so it may only ever update the row.

The price field was renamed (`priceMinor` → `unitPriceMinor`) rather than given a new meaning, so no client can read a unit price as the whole item's: `priceMinor` is now refused with 422.

## Known limits

Both are marked with `shortcut:` comments in the code, and both only matter when two people act in the same moment:

- **The 200-item limit** is counted before the insert (`shoppingListItem.service.ts`), so adds at the same moment can pass it by a few.
- **The currency lock** is one conditional update (`shoppingList.repository.ts`), so an item priced at the same moment can slip past it, leaving a price in the old currency's minor unit.

Settle either in a transaction that locks the list row, if it ever matters.

## Findings

- **The owner chose lists as their own entity** over a kind of memo. Sharing them like memos cost a refactor of the memo code first (`refactor: move the sharing rules, tag helpers and list cursor out of the memo code`), which left the generated spec, routes and types, and every memo test, unchanged.
- **Dropping a column with a default breaks the previous release's inserts.** Prisma writes every `@default` into its `INSERT`s, so the release that still knows the column fails to create rows once it is gone. That is why `drop_system_currency` creates the settings row itself. The old item columns could be dropped as they were, as every query on items selects its columns by name; running `main`'s code against a database without them showed it.
- **A raw query returns a JSON column differently on MySQL and MariaDB.** Prisma's own queries parse `variants` on both. A raw query gets it parsed on MySQL, where `JSON` is a type of its own, but as text on MariaDB, where it is a `LONGTEXT`. The first release of variants parsed the text it saw in the db tests, which run on MariaDB 11.4, and failed on the hosted databases, which are MySQL 8.0: every product search that found a product saved since (500). `searchProducts` now casts the column to text (`CAST(p.variants AS CHAR)`), so both servers return the same and the tests run the code production does. The whole db suite also passed on `mysql:8.0` when it was checked.
- **A global currency was the first design**, in the catalog's change. It only showed its problem once prices existed: one setting relabelled every stored price. Money stored in minor units needs its currency next to it.
