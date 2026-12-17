import { ValidateError } from '@tsoa/runtime';
/**
 * An entry's place in a list ordered newest first, such as the memo list: by creation time, then
 * uuid for ties.
 */
export type ListPosition = { createdAt: Date; uuid: string };

export const INVALID_CURSOR = 'Please provide the nextCursor of a previous page as the cursor';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The cursor of a list ordered newest first. `s` names the order, so a cursor of another
 * order (relevance, for a search) can be told apart and refused.
 */
type NewestCursor = { s: 'newest'; c: string; u: string };

const isNewestCursor = (value: unknown): value is NewestCursor => {
  if (typeof value !== 'object' || value === null) return false;
  const { s, c, u } = value as Record<string, unknown>;
  return (
    s === 'newest' &&
    typeof c === 'string' &&
    // Round-tripping rejects dates that parse but aren't what encodeListCursor writes.
    !Number.isNaN(Date.parse(c)) &&
    new Date(c).toISOString() === c &&
    typeof u === 'string' &&
    UUID.test(u)
  );
};

/**
 * The opaque `nextCursor` handed to clients: where the next page starts. Not signed, on
 * purpose: lists are always filtered by the caller's id, so a made-up cursor can only move
 * the start within their own list.
 */
export const encodeListCursor = ({ createdAt, uuid }: ListPosition): string =>
  Buffer.from(
    JSON.stringify({ s: 'newest', c: createdAt.toISOString(), u: uuid } satisfies NewestCursor),
  ).toString('base64url');

/** Reads a cursor from `encodeListCursor`. Anything else is a 422 on `cursor`, never a 500. */
export const decodeListCursor = (cursor: string): ListPosition => {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    value = undefined;
  }
  if (!isNewestCursor(value)) {
    // Keyed like tsoa's own query parameter errors, so clients see one shape.
    throw new ValidateError({ cursor: { message: INVALID_CURSOR } }, 'Validation failed');
  }
  return { createdAt: new Date(value.c), uuid: value.u };
};
