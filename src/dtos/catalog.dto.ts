import { Example } from '@tsoa/runtime';
import type { ItemUnit } from './shoppingList.dto';

/** A category that products, and later shopping list items, are grouped by, such as Dairy. */
export class ShoppingCategory {
  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  uuid!: string;

  @Example('Dairy')
  name!: string;
}

/** A new category, or a category's new name. */
export class ShoppingCategoryRequest {
  /**
   * Stored trimmed. Unique ignoring case and accents.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Dairy')
  name!: string;
}

/** The categories' new order. */
export class ShoppingCategoryOrderRequest {
  /** The uuid of every category, each once, in the order lists should show them. */
  @Example(['7c9e6679-7425-40de-944b-e07fc1f90ae7', '16fd2706-8baf-433b-82eb-8c7fada847da'])
  uuids!: string[];
}

/** A product to pick for a shopping list: one everyone has (SYSTEM), or one of your own (CUSTOM). */
export class Product {
  @Example('550e8400-e29b-41d4-a716-446655440000')
  uuid!: string;

  @Example('Milk')
  name!: string;

  /** The category the product goes in by default; null if it has none. */
  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  categoryUuid!: string | null;

  /** The unit an item picked from it starts with. */
  @Example('L')
  unit!: ItemUnit;

  @Example('SYSTEM')
  source!: 'SYSTEM' | 'CUSTOM';
}

/** A new product. */
export class ProductCreateRequest {
  /**
   * Stored trimmed. Unique ignoring case and accents: among the SYSTEM products, or among yours.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Oat milk')
  name!: string;

  /** The category the product goes in by default. Left out, it has none. */
  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  categoryUuid?: string;

  /** The unit an item picked from it starts with. Left out, PIECE. */
  @Example('L')
  unit?: ItemUnit;

  /** SYSTEM for everyone, which needs the global role MOD or ADMIN; CUSTOM for only you. */
  @Example('CUSTOM')
  source!: 'SYSTEM' | 'CUSTOM';
}

/** Changes to a product. Fields left out stay as they are. */
export class ProductUpdateRequest {
  /**
   * Stored trimmed. Unique ignoring case and accents: among the SYSTEM products, or among yours.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Oat drink')
  name?: string;

  /** The category the product goes in by default; null for none. */
  @Example(null)
  categoryUuid?: string | null;

  /** The unit an item picked from it starts with. */
  @Example('KG')
  unit?: ItemUnit;
}
