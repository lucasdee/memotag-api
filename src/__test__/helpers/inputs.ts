/** `count` distinct valid tag names. */
export const tagList = (count: number) => Array.from({ length: count }, (_, i) => `tag${i}`);

/** A syntactically valid email address of exactly `length` characters. */
export const emailOfLength = (length: number) =>
  `${'a'.repeat(64)}@${'b'.repeat(length - 64 - 1 - '.com'.length)}.com`;
