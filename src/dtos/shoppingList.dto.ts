import { Example } from '@tsoa/runtime';
import type { TagName } from './memo.dto';

export class ShoppingList {
  @Example('0b6e2f8a-5d1c-4f3e-9a7b-2c8d4e6f1a3b')
  uuid!: string;

  @Example('Weekend shopping')
  title!: string;

  /** Markdown, like a memo's content; empty when the list has none. */
  @Example('For the barbecue on Saturday.')
  description!: string;

  @Example('5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b')
  authorUuid!: string;

  @Example('alice')
  authorUsername!: string;

  /** The author's display name, or null if they have not set one. */
  @Example('Alice')
  authorDisplayName!: string | null;

  @Example('2024-01-01T00:00:00.000Z')
  createdAt!: Date;

  /**
   * When the list's title, description, tags or currency were last changed; its creation time if
   * never.
   */
  @Example('2024-01-02T00:00:00.000Z')
  updatedAt!: Date;

  /** Who last edited the list; null if no one has, or their account was deleted since. */
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  updatedByUuid!: string | null;

  /** The last editor's username; null like `updatedByUuid`. */
  @Example('bob')
  updatedByUsername!: string | null;

  /** The last editor's display name; null if they have not set one, or like `updatedByUuid`. */
  @Example('Bob')
  updatedByDisplayName!: string | null;

  /**
   * Starts at 1 and goes up with every edit of the title, description or tags. Send it back as
   * `expectedVersion` when saving an edit, so the save is refused if someone else changed the
   * list meanwhile.
   */
  @Example(2)
  version!: number;

  /** The list's tags, lowercased and sorted. */
  @Example(['groceries', 'weekend'])
  tags!: string[];

  /** How many items the list has. */
  @Example(10)
  itemCount!: number;

  /** How many of its items are checked. */
  @Example(3)
  checkedCount!: number;

  /** Whether every item is checked. A list without items isn't completed. */
  @Example(false)
  completed!: boolean;

  /**
   * What the priced items cost together, in the currency's minor unit: each item's quantity times
   * its unit price, rounded half up per item. Null if no item has a price.
   */
  @Example(3247)
  totalMinor!: number | null;

  /**
   * The ISO 4217 code of the currency the list's prices are in: its author's default when it was
   * created. It changes only while no item has a price.
   */
  @Example('PLN')
  currency!: string;
}

/** A shopping list as an overview shows it: its title and how far along it is. */
export class ShoppingListSummary {
  @Example('0b6e2f8a-5d1c-4f3e-9a7b-2c8d4e6f1a3b')
  uuid!: string;

  @Example('Weekend shopping')
  title!: string;

  @Example(10)
  itemCount!: number;

  /** How many of its items are checked. */
  @Example(3)
  checkedCount!: number;

  /** Whether every item is checked. A list without items isn't completed. */
  @Example(false)
  completed!: boolean;
}

/** A shopping list's new currency. */
export class ShoppingListCurrencyRequest {
  /** @pattern ^[A-Z]{3}$ Please provide a currency as a three-letter ISO 4217 code, such as PLN */
  @Example('EUR')
  currency!: string;
}

/** Your assignment to a shopping list, with the list where it is included. */
export class ShoppingListOnUser {
  @Example('0b6e2f8a-5d1c-4f3e-9a7b-2c8d4e6f1a3b')
  listUuid!: string;

  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  @Example('5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b')
  assignedByUuid!: string;

  @Example('2024-01-01T00:00:00.000Z')
  assignedAt!: Date;

  /** Your role on the list, not your global role. */
  @Example('USER')
  role!: 'USER' | 'MOD' | 'ADMIN';

  list?: ShoppingList;
}

/** A page of the shopping lists assigned to you, newest first. */
export class ShoppingListPage {
  items!: ShoppingListOnUser[];

  /**
   * Pass it as `cursor` to get the next page; null on the last page. It is opaque: send it
   * back unchanged, and don't build or read it, as its format may change.
   */
  @Example(
    'eyJzIjoibmV3ZXN0IiwiYyI6IjIwMjQtMDEtMDFUMDA6MDA6MDAuMDAwWiIsInUiOiIwYjZlMmY4YS01ZDFjLTRmM2UtOWE3Yi0yYzhkNGU2ZjFhM2IifQ',
  )
  nextCursor!: string | null;
}

/** A user a shopping list is assigned to, with their role on it and who assigned them. */
export class ShoppingListAssignment {
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  @Example('bob')
  username!: string;

  /** The assignee's display name, or null if they have not set one. */
  @Example('Bob')
  displayName!: string | null;

  /** The assignee's role on the list, not their global role. */
  @Example('USER')
  role!: 'USER' | 'MOD' | 'ADMIN';

  @Example('2024-01-01T00:00:00.000Z')
  assignedAt!: Date;

  @Example('5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b')
  assignedByUuid!: string;

  @Example('alice')
  assignedByUsername!: string;

  /** The display name of whoever assigned the user, or null if they have not set one. */
  @Example('Alice')
  assignedByDisplayName!: string | null;
}

export class ShoppingListCreateRequest {
  /**
   * @isString Please provide a valid title
   * @minLength 3 Please provide a title that is at least 3 characters long
   * @maxLength 128 Please provide a title that is at most 128 characters long
   */
  @Example('Weekend shopping')
  title!: string;

  /**
   * Markdown. Left out, the list has none.
   * @isString Please provide a valid description
   * @maxLength 21845 Please provide a description that is at most 21845 characters long
   */
  @Example('For the barbecue on Saturday.')
  description?: string;

  /**
   * Tags to put on the list. Duplicates (ignoring case) are merged.
   * @maxItems 10 Please provide at most 10 tags
   */
  @Example(['groceries', 'weekend'])
  tags?: TagName[];
}

/** Changes to a shopping list. Fields left out stay as they are. */
export class ShoppingListUpdateRequest {
  /**
   * @isString Please provide a valid title
   * @minLength 3 Please provide a title that is at least 3 characters long
   * @maxLength 128 Please provide a title that is at most 128 characters long
   */
  @Example('Saturday shopping')
  title?: string;

  /**
   * Markdown; an empty string removes it.
   * @isString Please provide a valid description
   * @maxLength 21845 Please provide a description that is at most 21845 characters long
   */
  @Example('For the barbecue.')
  description?: string;

  /**
   * The list's new tags, replacing all current ones. An empty list removes them all.
   * Duplicates (ignoring case) are merged.
   * @maxItems 10 Please provide at most 10 tags
   */
  @Example(['groceries'])
  tags?: TagName[];

  /**
   * The list's `version` the changes were made to. If the list has another version by now,
   * someone else changed it, and nothing is saved (409). Leave it out to save regardless.
   * @isInt Please provide the list's version as a whole number
   * @minimum 1 Please provide the list's version as a whole number of at least 1
   */
  @Example(2)
  expectedVersion?: number;
}

export class ShoppingListOnUserCreateRequest {
  /**
   * @isString Please provide a valid shopping list UUID
   * @pattern ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ Please provide a valid shopping list UUID
   */
  @Example('0b6e2f8a-5d1c-4f3e-9a7b-2c8d4e6f1a3b')
  listUuid!: string;

  /**
   * @isString Please provide a valid user UUID
   * @pattern ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ Please provide a valid user UUID
   */
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  /**
   * The assignee's role on the list. Defaults to USER. Only the list's ADMINs can assign MOD
   * or ADMIN.
   */
  @Example('USER')
  role?: 'USER' | 'MOD' | 'ADMIN';
}

export class ShoppingListTagCount {
  @Example('groceries')
  name!: string;

  /** How many of the caller's shopping lists carry the tag. */
  @Example(3)
  listCount!: number;
}

/**
 * What an item's quantity counts, and what its unit price is per: pieces, kilograms, litres,
 * packs or metres.
 */
export type ItemUnit = 'PIECE' | 'KG' | 'L' | 'PACK' | 'M';

/**
 * An item on a shopping list. Its name and category are its own: picked from a product, they
 * were copied, and `productUuid` links to that product while it exists. It costs its quantity
 * times its unit price, rounded half up to the minor unit.
 */
export class ShoppingListItem {
  @Example('7d2a1c3e-8f4b-4a6d-9e1c-2b3a4c5d6e7f')
  uuid!: string;

  @Example('Milk')
  name!: string;

  @Example('The organic one')
  description!: string | null;

  /** The variant it was picked as, such as a size; null for none. */
  @Example('60 l')
  variant!: string | null;

  /** How many units, with at most 2 decimals; 1 unless set. */
  @Example(2)
  quantity!: number;

  @Example('L')
  unit!: ItemUnit;

  /** The price of one unit, in the currency's minor unit (grosze for PLN). */
  @Example(399)
  unitPriceMinor!: number | null;

  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  categoryUuid!: string | null;

  /** The product it was picked from, while that exists; null for one typed in. */
  @Example('550e8400-e29b-41d4-a716-446655440000')
  productUuid!: string | null;

  /** Where that product is: everyone's (SYSTEM) or someone's own (CUSTOM); null without one. */
  @Example('SYSTEM')
  source!: 'SYSTEM' | 'CUSTOM' | null;

  @Example(true)
  checked!: boolean;

  /** When it was checked; null while it isn't. */
  @Example('2024-01-02T10:42:00.000Z')
  checkedAt!: Date | null;

  /** Who checked it; null while it isn't, or once their account is deleted. */
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  checkedByUuid!: string | null;

  @Example('bob')
  checkedByUsername!: string | null;

  @Example('Bob')
  checkedByDisplayName!: string | null;

  @Example('2024-01-01T00:00:00.000Z')
  createdAt!: Date;
}

/**
 * A new item. Picked from a product, the client sends its name, category and unit too, and the
 * variant chosen.
 */
export class ShoppingListItemCreateRequest {
  /**
   * Stored trimmed.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Milk')
  name!: string;

  /**
   * @isString Please provide a valid description
   * @maxLength 256 Please provide a description that is at most 256 characters long
   */
  @Example('The organic one')
  description?: string;

  /**
   * The variant picked, such as a size. Its own text, like the name: it needn't be one of the
   * product's variants.
   * @isString Please provide a valid variant
   * @maxLength 32 Please provide a variant that is at most 32 characters long
   */
  @Example('60 l')
  variant?: string;

  /**
   * How many units, with at most 2 decimals. Left out, 1.
   * @isFloat Please provide the quantity as a number
   * @minimum 0.01 Please provide a quantity of at least 0.01
   * @maximum 9999.99 Please provide a quantity of at most 9999.99
   */
  @Example(2)
  quantity?: number;

  /** Left out, PIECE. */
  @Example('L')
  unit?: ItemUnit;

  /**
   * The price of one unit, in the currency's minor unit.
   * @isInt Please provide the price as a whole number of the currency's minor unit
   * @minimum 0 Please provide a price of at least 0
   * @maximum 999999999 Please provide a price of at most 999999999
   */
  @Example(399)
  unitPriceMinor?: number;

  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  categoryUuid?: string;

  /** The product it was picked from: a SYSTEM one, or one of your own. */
  @Example('550e8400-e29b-41d4-a716-446655440000')
  productUuid?: string;
}

/** Changes to an item. Fields left out stay as they are; null removes an optional one. */
export class ShoppingListItemUpdateRequest {
  /**
   * Stored trimmed.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Whole milk')
  name?: string;

  /**
   * @isString Please provide a valid description
   * @maxLength 256 Please provide a description that is at most 256 characters long
   */
  @Example(null)
  description?: string | null;

  /**
   * The variant, such as a size; null removes it.
   * @isString Please provide a valid variant
   * @maxLength 32 Please provide a variant that is at most 32 characters long
   */
  @Example('80 l')
  variant?: string | null;

  /**
   * How many units, with at most 2 decimals.
   * @isFloat Please provide the quantity as a number
   * @minimum 0.01 Please provide a quantity of at least 0.01
   * @maximum 9999.99 Please provide a quantity of at most 9999.99
   */
  @Example(3)
  quantity?: number;

  @Example('L')
  unit?: ItemUnit;

  /**
   * The price of one unit; null removes it.
   * @isInt Please provide the price as a whole number of the currency's minor unit
   * @minimum 0 Please provide a price of at least 0
   * @maximum 999999999 Please provide a price of at most 999999999
   */
  @Example(449)
  unitPriceMinor?: number | null;

  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  categoryUuid?: string | null;
}

/** Checks or unchecks an item: the state to set, so two people tapping it don't undo each other. */
export class ShoppingListItemCheckRequest {
  /** @isBoolean Please provide true or false for whether the item is checked */
  @Example(true)
  checked!: boolean;
}
