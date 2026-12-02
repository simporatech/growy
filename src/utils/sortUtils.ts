/**
 * Locale-aware, case-insensitive alphabetical string comparison.
 */
export function compareAlpha(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

/**
 * Sorts dropdown/select options alphabetically (A → Z) by `label`,
 * keeping any specified `pinnedFirstIds` (such as `'all'` or `'none'`) at the top.
 */
export function sortOptionsAlpha<T extends { id: string; label: string }>(
  options: T[],
  pinnedFirstIds: string[] = []
): T[] {
  if (pinnedFirstIds.length === 0) {
    return [...options].sort((a, b) => compareAlpha(a.label, b.label));
  }
  const pinnedSet = new Set(pinnedFirstIds);
  const pinned = pinnedFirstIds
    .map((id) => options.find((opt) => opt.id === id))
    .filter((opt): opt is T => Boolean(opt));
  const rest = options
    .filter((opt) => !pinnedSet.has(opt.id))
    .sort((a, b) => compareAlpha(a.label, b.label));
  return [...pinned, ...rest];
}
