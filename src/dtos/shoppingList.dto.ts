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

  /** When the list's title, description or tags were last edited; its creation time if never. */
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
