import { bodyValidationError } from './bodyValidationError';

/** The same limit as the DTOs' `name`; the columns are VARCHAR(64). */
const MAX_NAME_LENGTH = 64;

/**
 * A category's, product's or shopping list item's name, trimmed and in NFC, so names that look
 * alike are stored alike and unique indexes catch them. The DTO checked the name as sent, so its
 * length is checked again: trimming can empty it, and NFC lengthens a few characters (U+FB2C
 * becomes three).
 * Throws the same 422 ValidateError, with the same messages, that tsoa raises for the DTO.
 */
export const normalizeName = (name: string): string => {
  const normalized = name.normalize('NFC').trim();
  if (!normalized) {
    throw bodyValidationError('name', 'Please provide a name that is at least 1 character long');
  }
  if (normalized.length > MAX_NAME_LENGTH) {
    throw bodyValidationError(
      'name',
      `Please provide a name that is at most ${MAX_NAME_LENGTH} characters long`,
    );
  }
  return normalized;
};

/**
 * An optional text such as an item's description, trimmed and in NFC, with its length checked
 * again like `normalizeName`'s: undefined stays (no change), and null or what is only spaces
 * becomes null (none).
 */
export const normalizeOptionalText = (
  text: string | null | undefined,
  field: string,
  maxLength: number,
): string | null | undefined => {
  if (text === undefined) return undefined;
  const normalized = text?.normalize('NFC').trim();
  if (!normalized) return null;
  if (normalized.length > maxLength) {
    throw bodyValidationError(
      field,
      `Please provide a ${field} that is at most ${maxLength} characters long`,
    );
  }
  return normalized;
};
