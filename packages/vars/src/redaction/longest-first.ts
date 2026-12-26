/** Each spelling once, the longest of all first, so a shorter one finds nothing left to eat. */
export function longestFirst(spellings: readonly string[]): string[] {
    return [...new Set(spellings)].sort((first, second) => second.length - first.length);
}
