const MARKS = /\p{M}/gu;

/** A text as a filter compares it: no case and no accents. */
function folded(text: string): string {
    return text.normalize('NFD').replace(MARKS, '').toLowerCase();
}

/** Whether what was typed is found in any of the texts; nothing typed finds everything. */
export function matchesFilter(query: string, texts: readonly string[]): boolean {
    const wanted = folded(query.trim());

    return texts.some((text) => folded(text).includes(wanted));
}
