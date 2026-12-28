import type {
    ClashPart,
    ClashRow,
    DiffPart,
    DiffRow,
    FilePart,
    Mark,
    PartLine,
} from '@mandor/merge';

/** The part whose value names a file to the program and says nothing to a person. */
const IDENTIFIER = 'id';

/** The part that lists what a folder orders, each by what its file is called. */
export const ORDER = 'order';

/** What a person calls the children of a folder, by what its order calls them. */
export type ChildNames = ReadonlyMap<string, string>;

/** The names before a change and after it. */
export type SidesNames = { before: ChildNames; after: ChildNames };

/** The line of an order saying the name of what it orders, never what its file is called. */
function named<L extends PartLine & { mark?: Mark }>(line: L, names: ChildNames): L {
    const child = line.text.replace(/^- /, '');
    const shown = { ...line, text: names.get(child) ?? child.replace(/\.md$/, '') };

    // The span that differed was of the text that is gone.
    delete shown.mark;

    return shown;
}

/** Which side of the change names what a row of an order lists. */
const SIDE = { removed: 'before', added: 'after', same: 'after' } as const;

function namedRow(row: DiffRow, names: SidesNames): DiffRow {
    const shown = { ...row, line: named(row.line, names[SIDE[row.kind]]) };

    delete shown.mark;

    return shown;
}

/**
 * A comparison as a person reads it: an order by the names of what it orders, and the identifier
 * only when it is all that changed.
 */
export function shownDiff(parts: readonly DiffPart[], names: SidesNames): DiffPart[] {
    const elsewhere = parts.some(
        (part) => part.name !== IDENTIFIER && part.rows.some((row) => row.kind !== 'same'),
    );

    return parts
        .filter((part) => part.name !== IDENTIFIER || !elsewhere)
        .map((part) =>
            part.name === ORDER
                ? { ...part, rows: part.rows.map((row) => namedRow(row, names)) }
                : part,
        );
}

function namedClashRow(row: ClashRow, names: ChildNames): ClashRow {
    if ('line' in row) {
        return { ...row, line: named(row.line, names) };
    }

    return {
        ...row,
        ours: row.ours.map((line) => named(line, names)),
        theirs: row.theirs.map((line) => named(line, names)),
    };
}

/**
 * A clash as a person reads it: an order by the names of what it orders, and the identifier only
 * when it has to be picked or there is nothing else.
 */
export function shownClash(
    { parts, result }: { parts: readonly ClashPart[]; result: readonly FilePart[] },
    names: ChildNames,
): { parts: ClashPart[]; result: FilePart[] } {
    const asked = parts.some(
        (part) => part.name === IDENTIFIER && part.rows.some((row) => 'units' in row),
    );
    const hidden = !asked && parts.some((part) => part.name !== IDENTIFIER);

    function shows({ name }: { name: string }): boolean {
        return !hidden || name !== IDENTIFIER;
    }

    return {
        parts: parts
            .filter(shows)
            .map((part) =>
                part.name === ORDER
                    ? { ...part, rows: part.rows.map((row) => namedClashRow(row, names)) }
                    : part,
            ),
        result: result
            .filter(shows)
            .map((part) =>
                part.name === ORDER
                    ? { ...part, lines: part.lines.map((line) => named(line, names)) }
                    : part,
            ),
    };
}
