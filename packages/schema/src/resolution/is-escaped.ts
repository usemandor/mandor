/**
 * Whether what starts at `index` is escaped: an odd number of backslashes right before it. An even
 * number spells backslashes of their own, as in `C:\\\\{{dir}}` inside a JSON string, and what
 * follows them is not touched.
 */
export function isEscaped(text: string, index: number): boolean {
    let before = index;

    while (before > 0 && text[before - 1] === '\\') {
        before -= 1;
    }

    return (index - before) % 2 === 1;
}
