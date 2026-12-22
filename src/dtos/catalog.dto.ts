import { Example } from '@tsoa/runtime';
import type { ItemUnit } from './shoppingList.dto';

/** The icon a category shows: one of the drawings the PWA has. */
export type CategoryIcon =
  | 'FRUIT'
  | 'VEGETABLES'
  | 'BREAD'
  | 'DAIRY'
  | 'MEAT'
  | 'COLD_CUTS'
  | 'FISH_SEAFOOD'
  | 'FROZEN'
  | 'PASTA_RICE_GRAINS'
  | 'BAKING'
  | 'CANNED_PRESERVES'
  | 'SPICES'
  | 'SAUCES_CONDIMENTS'
  | 'OILS_VINEGARS'
  | 'SWEETS'
  | 'SALTY_SNACKS'
  | 'COFFEE_TEA'
  | 'DRINKS'
  | 'ALCOHOL'
  | 'READY_MEALS'
  | 'HOUSEHOLD_CHEMICALS'
  | 'COSMETICS_HYGIENE'
  | 'PAPER_PRODUCTS'
  | 'BABY'
  | 'PETS'
  | 'ELECTRONICS';

/** A category that products and shopping list items are grouped by, such as Dairy. */
export class ShoppingCategory {
  @Example('7c9e6679-7425-40de-944b-e07fc1f90ae7')
  uuid!: string;

  @Example('Dairy')
  name!: string;

  /** The icon it shows; null if it has none. */
  @Example('DAIRY')
  icon!: CategoryIcon | null;
}

/** A new category. */
export class ShoppingCategoryRequest {
  /**
   * Stored trimmed. Unique ignoring case and accents.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Dairy')
  name!: string;

  /** The icon it shows. Left out, it has none. */
  @Example('DAIRY')
  icon?: CategoryIcon;
}

/** Changes to a category. Fields left out stay as they are. */
export class ShoppingCategoryUpdateRequest {
  /**
   * Stored trimmed. Unique ignoring case and accents.
   * @isString Please provide a valid name
   * @minLength 1 Please provide a name that is at least 1 character long
   * @maxLength 64 Please provide a name that is at most 64 characters long
   */
  @Example('Dairy')
  name?: string;

  /** The icon it shows; null for none. */
  @Example('DAIRY')
  icon?: CategoryIcon | null;
}

/** The categories' new order. */
export class ShoppingCategoryOrderRequest {
  /** The uuid of every category, each once, in the order lists should show them. */
  @Example(['7c9e6679-7425-40de-944b-e07fc1f90ae7', '16fd2706-8baf-433b-82eb-8c7fada847da'])
  uuids!: string[];
}

/**
 * One of a product's variants, such as a size (60 l). Stored trimmed and in NFC.
 * @isString Please provide a valid variant
 * @minLength 1 Please provide a variant that is at least 1 character long
 * @maxLength 32 Please provide a variant that is at most 32 characters long
 */
export type VariantLabel = string;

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

  /** Its variants, such as sizes, in the order they are offered; empty for none. */
  @Example(['35 l', '60 l', '120 l'])
  variants!: string[];

  /** The variant offered first when it is picked: one of `variants`, or null for none. */
  @Example('60 l')
  defaultVariant!: string | null;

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

  /**
   * Its variants, such as sizes, in the order they are offered. Duplicates (ignoring case) are
   * merged. Left out, none.
   * @maxItems 20 Please provide at most 20 variants
   */
  @Example(['35 l', '60 l', '120 l'])
  variants?: VariantLabel[];

  /** The variant offered first when it is picked: one of `variants`. Left out, none. */
  @Example('60 l')
  defaultVariant?: VariantLabel;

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

  /**
   * Replaces its variants. Duplicates (ignoring case) are merged, and a default that isn't among
   * them any more is removed.
   * @maxItems 20 Please provide at most 20 variants
   */
  @Example(['35 l', '60 l', '80 l', '120 l'])
  variants?: VariantLabel[];

  /** The variant offered first when it is picked: one of its variants; null for none. */
  @Example('80 l')
  defaultVariant?: VariantLabel | null;
}
