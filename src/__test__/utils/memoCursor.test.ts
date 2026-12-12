import { describe, it, expect } from 'vitest';
import { ValidateError } from '@tsoa/runtime';
import { decodeMemoCursor, encodeMemoCursor, INVALID_CURSOR } from '../../utils/memoCursor';

const position = {
  createdAt: new Date('2026-01-01T12:34:56.789Z'),
  uuid: '123e4567-e89b-12d3-a456-426614174000',
};

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('memoCursor', () => {
  it('decodes what it encodes', () => {
    const cursor = encodeMemoCursor(position);

    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeMemoCursor(cursor)).toEqual(position);
  });

  it.each([
    ['not base64 JSON', 'not a cursor'],
    ['JSON that is not an object', encode('newest')],
    ['null', encode(null)],
    ['another order', encode({ s: 'relevance', c: '2026-01-01T00:00:00.000Z', u: position.uuid })],
    ['a missing date', encode({ s: 'newest', u: position.uuid })],
    ['an invalid date', encode({ s: 'newest', c: 'yesterday', u: position.uuid })],
    ['a date in another format', encode({ s: 'newest', c: '2026-01-01', u: position.uuid })],
    ['an invalid uuid', encode({ s: 'newest', c: '2026-01-01T00:00:00.000Z', u: 'abc' })],
    ['an uppercase uuid', encode({ s: 'newest', c: '2026-01-01T00:00:00.000Z', u: 'ABC' })],
  ])('rejects %s with a 422 on cursor', (_name, cursor) => {
    let error: unknown;
    try {
      decodeMemoCursor(cursor);
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(ValidateError);
    expect((error as ValidateError).fields).toEqual({ cursor: { message: INVALID_CURSOR } });
  });
});
