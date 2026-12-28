/**
 * The sections that stand folded: the ones the person left folded, or, while they never folded or
 * opened any, the ones the app ships folded.
 */
export function foldedSections(
    saved: readonly string[] | undefined,
    sections: readonly { id: string; startsFolded?: boolean }[],
): readonly string[] {
    const shipped = sections.filter((section) => section.startsFolded === true);

    return saved ?? shipped.map((section) => section.id);
}

/**
 * The folded sections once one opens or folds. Folded ids stay in the order they were written, so
 * the session file keeps still.
 */
export function withFolded(collapsed: readonly string[], id: string, open: boolean): string[] {
    if (open) {
        return collapsed.filter((folded) => folded !== id);
    }

    return collapsed.includes(id) ? [...collapsed] : [...collapsed, id];
}
