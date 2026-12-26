const BYTES = new TextEncoder();

/**
 * The longest start of a name that fits the bytes a disk counts, never cutting a letter in two.
 * A cut that lands after a separator leaves it out: whatever is written next brings its own.
 */
export function withinBytes(name: string, budget: number): string {
    let used = 0;
    let kept = '';

    for (const letter of name) {
        used += BYTES.encode(letter).length;

        if (used > budget) {
            return kept.replace(/-+$/u, '');
        }

        kept += letter;
    }

    return kept;
}
