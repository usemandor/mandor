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

/** The parts that say where an import brought something from. */
const ORIGINS: ReadonlySet<string> = new Set(['importOrigin', 'origin']);

/** The lines of an origin the next import reads and a person has no use for. */
const TRACE = /^(?:fingerprint|sourceId): /;

/** Whether a line of a part names something to the program and says nothing to a person. */
function isInner(part: string, text: string): boolean {
    return part === IDENTIFIER || (ORIGINS.has(part) && TRACE.test(text));
}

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

/** The parts without what only the program reads; a part left with nothing goes. */
function withoutInner(parts: readonly DiffPart[]): DiffPart[] {
    return parts
        .map((part) => ({
            ...part,
            rows: part.rows.filter((row) => !isInner(part.name, row.line.text)),
        }))
        .filter((part) => part.rows.length > 0);
}

/**
 * A comparison as a person reads it: an order by the names of what it orders, and what only the
 * program reads (the identifier, the trace of an import) when it is all that changed.
 */
export function shownDiff(parts: readonly DiffPart[], names: SidesNames): DiffPart[] {
    const told = withoutInner(parts);
    const elsewhere = told.some((part) => part.rows.some((row) => row.kind !== 'same'));

    return (elsewhere ? told : parts).map((part) =>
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

/** The names of the parts of a clash that ask the person to pick something. */
function askedParts(parts: readonly ClashPart[]): ReadonlySet<string> {
    const asking = parts.filter((part) => part.rows.some((row) => 'units' in row));

    return new Set(asking.map((part) => part.name));
}

type Clash = { parts: ClashPart[]; result: FilePart[] };

/** The clash without what only the program reads, save in a part that has to be picked. */
function clashWithoutInner(parts: readonly ClashPart[], result: readonly FilePart[]): Clash {
    const asked = askedParts(parts);

    function shows(name: string, text: string): boolean {
        return asked.has(name) || !isInner(name, text);
    }

    return {
        parts: parts
            .map((part) => ({
                ...part,
                rows: part.rows.filter(
                    (row) => !('line' in row) || shows(part.name, row.line.text),
                ),
            }))
            .filter((part) => part.rows.length > 0),
        result: result
            .map((part) => ({
                ...part,
                lines: part.lines.filter((line) => shows(part.name, line.text)),
            }))
            .filter((part) => part.lines.length > 0),
    };
}

/**
 * A clash as a person reads it: an order by the names of what it orders, and what only the
 * program reads when it has to be picked or there is nothing else.
 */
export function shownClash(
    clash: { parts: readonly ClashPart[]; result: readonly FilePart[] },
    names: ChildNames,
): Clash {
    const told = clashWithoutInner(clash.parts, clash.result);
    const { parts, result } = told.parts.length > 0 ? told : clash;

    return {
        parts: parts.map((part) =>
            part.name === ORDER
                ? { ...part, rows: part.rows.map((row) => namedClashRow(row, names)) }
                : part,
        ),
        result: result.map((part) =>
            part.name === ORDER
                ? { ...part, lines: part.lines.map((line) => named(line, names)) }
                : part,
        ),
    };
}
