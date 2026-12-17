/**
 * `text` with LIKE's wildcards (`%`, `_`) and its escape character (`\`) escaped, so a search
 * matches them literally. Prisma's `contains` doesn't escape them itself.
 */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** A LIKE pattern matching values that contain `text`, with its wildcards escaped. */
export const likeContaining = (text: string) => `%${escapeLike(text)}%`;
