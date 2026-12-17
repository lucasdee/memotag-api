/**
 * Trims, lowercases and de-duplicates tag names, so a tag is the same whatever its case. Tags
 * are stored that way (`tags.name` is unique).
 */
export const normalizeTags = (tags: string[] = []): string[] => [
  ...new Set(tags.map((tag) => tag.trim().toLowerCase())),
];
