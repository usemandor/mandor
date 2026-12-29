/** What placing a section reads of it: its name and where it ships. */
type Placed = { id: string; order: number };

/**
 * The sections in the order the person left them. One their order does not name lands where it
 * ships: after the last of theirs that ships before it. A name nobody registers is passed over.
 */
export function arrangedSections<S extends Placed>(
    sections: readonly S[],
    saved: readonly string[] = [],
): S[] {
    const factory = sections.toSorted((one, other) => one.order - other.order);
    const kept = saved.flatMap((id) => factory.filter((section) => section.id === id));
    const arranged = [...new Set(kept)];

    for (const section of factory) {
        if (arranged.includes(section)) {
            continue;
        }

        const before = arranged.findLastIndex((other) => other.order < section.order);

        arranged.splice(before + 1, 0, section);
    }

    return arranged;
}

/** The ids once `id` stands at `at`, counted among the others; out of range stops at the end. */
export function movedSection(ids: readonly string[], id: string, at: number): string[] {
    const others = ids.filter((other) => other !== id);

    return others.toSpliced(Math.max(0, at), 0, id);
}
