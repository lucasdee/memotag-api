import { Example } from '@tsoa/runtime';

/**
 * A tag name. It is stored lowercased, so "Home" and "home" are the same tag.
 * @pattern ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ Tags may only contain letters, digits, "-" and "_", start with a letter or digit, and be at most 32 characters long
 */
export type TagName = string;

export class Memo {
  @Example('123e4567-e89b-12d3-a456-426614174000')
  uuid!: string;

  @Example('My first memo')
  title!: string;

  @Example('This is the content of my first memo.')
  content!: string;

  @Example('5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b')
  authorUuid!: string;

  @Example('alice')
  authorUsername!: string;

  /** The author's display name, or null if they have not set one. */
  @Example('Alice')
  authorDisplayName!: string | null;

  @Example('2024-01-01T00:00:00.000Z')
  createdAt!: Date;

  /** When the memo was last edited; its creation time if it never was. */
  @Example('2024-01-02T00:00:00.000Z')
  updatedAt!: Date;

  /** Who last edited the memo; null if no one has, or their account was deleted since. */
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  updatedByUuid!: string | null;

  /** The last editor's username; null like `updatedByUuid`. */
  @Example('bob')
  updatedByUsername!: string | null;

  /** The last editor's display name; null if they have not set one, or like `updatedByUuid`. */
  @Example('Bob')
  updatedByDisplayName!: string | null;

  /**
   * Starts at 1 and goes up with every edit. Send it back as `expectedVersion` when saving
   * an edit, so the save is refused if someone else changed the memo meanwhile.
   */
  @Example(2)
  version!: number;

  /** The memo's tags, lowercased and sorted. */
  @Example(['groceries', 'home'])
  tags!: string[];
}

/** A memo as an overview shows it: enough to name and open it, without its content. */
export class MemoSummary {
  @Example('123e4567-e89b-12d3-a456-426614174000')
  uuid!: string;

  @Example('My first memo')
  title!: string;

  /** When the memo was last edited; its creation time if it never was. */
  @Example('2024-01-02T00:00:00.000Z')
  updatedAt!: Date;
}

export class MemoOnUser {
  @Example('123e4567-e89b-12d3-a456-426614174000')
  memoUuid!: string;

  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  @Example('5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b')
  assignedByUuid!: string;

  @Example('2024-01-01T00:00:00.000Z')
  assignedAt!: Date;

  @Example('USER')
  role!: 'USER' | 'MOD' | 'ADMIN';

  memo?: Memo;
}

/** A page of the memos assigned to you, newest first. */
export class MemoPage {
  items!: MemoOnUser[];

  /**
   * Pass it as `cursor` to get the next page; null on the last page. It is opaque: send it
   * back unchanged, and don't build or read it, as its format may change.
   */
  @Example(
    'eyJzIjoibmV3ZXN0IiwiYyI6IjIwMjQtMDEtMDFUMDA6MDA6MDAuMDAwWiIsInUiOiIxMjNlNDU2Ny1lODliLTEyZDMtYTQ1Ni00MjY2MTQxNzQwMDAifQ',
  )
  nextCursor!: string | null;
}

/** A user a memo is assigned to, with their role on it and who assigned them. */
export class MemoAssignment {
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  @Example('bob')
  username!: string;

  /** The assignee's display name, or null if they have not set one. */
  @Example('Bob')
  displayName!: string | null;

  /** The assignee's role on the memo, not their global role. */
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

export class MemoCreateRequest {
  /**
   * @isString Please provide a valid title
   * @minLength 3 Please provide a title that is at least 3 characters long
   * @maxLength 128 Please provide a title that is at most 128 characters long
   */
  @Example('My first memo')
  title!: string;

  /**
   * @isString Please provide valid content
   * @minLength 3 Please provide content that is at least 3 characters long
   * @maxLength 21845 Please provide content that is at most 21845 characters long
   */
  @Example('This is the content of my first memo.')
  content!: string;

  /**
   * Tags to put on the memo. Duplicates (ignoring case) are merged.
   * @maxItems 10 Please provide at most 10 tags
   */
  @Example(['groceries', 'home'])
  tags?: TagName[];
}

/** Changes to a memo. Fields left out stay as they are. */
export class MemoUpdateRequest {
  /**
   * @isString Please provide a valid title
   * @minLength 3 Please provide a title that is at least 3 characters long
   * @maxLength 128 Please provide a title that is at most 128 characters long
   */
  @Example('My edited memo')
  title?: string;

  /**
   * @isString Please provide valid content
   * @minLength 3 Please provide content that is at least 3 characters long
   * @maxLength 21845 Please provide content that is at most 21845 characters long
   */
  @Example('This is the edited content of my memo.')
  content?: string;

  /**
   * The memo's new tags, replacing all current ones. An empty list removes them all.
   * Duplicates (ignoring case) are merged.
   * @maxItems 10 Please provide at most 10 tags
   */
  @Example(['groceries', 'home'])
  tags?: TagName[];

  /**
   * The memo's `version` the changes were made to. If the memo has another version by now,
   * someone else changed it, and nothing is saved (409). Leave it out to save regardless.
   * @isInt Please provide the memo's version as a whole number
   * @minimum 1 Please provide the memo's version as a whole number of at least 1
   */
  @Example(2)
  expectedVersion?: number;
}

export class MemoOnUserCreateRequest {
  /**
   * @isString Please provide a valid memo UUID
   * @pattern ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ Please provide a valid memo UUID
   */
  @Example('123e4567-e89b-12d3-a456-426614174000')
  memoUuid!: string;

  /**
   * @isString Please provide a valid user UUID
   * @pattern ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ Please provide a valid user UUID
   */
  @Example('9b2d7c1e-4f3a-4b6c-9d8e-7f6a5b4c3d2e')
  userUuid!: string;

  /**
   * The assignee's role on the memo. Defaults to USER. Only the memo's ADMINs can
   * assign MOD or ADMIN.
   */
  @Example('USER')
  role?: 'USER' | 'MOD' | 'ADMIN';
}
