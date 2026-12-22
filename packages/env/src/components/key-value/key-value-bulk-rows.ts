import { matchedRequestLines, unchangedEdges, type RequestLine } from '@mandor/schema';

import { nextLineId } from '../../lib/entry-line.js';

import type { KeyValueLine } from './key-value-line.js';

/** A table line as the matcher reads a row, carrying the line itself so nothing the table keeps is lost. */
type BulkRow = RequestLine & { line: KeyValueLine };

/** The pair one bulk line spells. A line that carries no `:` keeps its value empty. */
function lineOfBulkRow(row: string): { disabled: boolean; key: string; value: string } {
    const disabled = row.startsWith('//');
    const clean = disabled ? row.slice(2) : row;
    const at = clean.indexOf(':');

    return {
        disabled,
        key: at === -1 ? clean : clean.slice(0, at),
        value: at === -1 ? '' : clean.slice(at + 1),
    };
}

/** How the bulk text spells a line: `key:value`, commented with `//` when it is disabled. */
function bulkSpellingOf(line: KeyValueLine): string {
    return `${line.disabled ? '//' : ''}${line.name}:${line.value}`;
}

/**
 * The bulk text of the lines: one `key:value` per line, the disabled ones commented with `//`.
 * The text is the same table said in one column; nothing in it is a dialect of its own.
 */
export function bulkTextOf(lines: readonly KeyValueLine[]): string {
    return lines.map(bulkSpellingOf).join('\n');
}

/** The lines of a table as rows to match the bulk text against. */
function bulkRowsOf(lines: readonly KeyValueLine[]): BulkRow[] {
    return lines.map((line) => ({
        enabled: !line.disabled,
        key: line.name,
        line,
        required: line.required,
        schema: line.schema,
        value: line.value,
    }));
}

function isBulkRow(row: RequestLine): row is BulkRow {
    return 'line' in row;
}

/** The line a matched row says: the line it was, or the same one when the text changed nothing. */
function spelledLine(row: BulkRow): KeyValueLine {
    const { line } = row;

    if (line.name === row.key && line.value === row.value && line.disabled === !row.enabled) {
        return line;
    }

    const written = { ...line, disabled: !row.enabled, name: row.key, value: row.value };

    if (line.required === row.required && line.schema === row.schema) {
        return written;
    }

    // Said, even when it is nothing: a contract left behind must not come back from the owner.
    return { ...written, required: row.required, schema: row.schema };
}

/**
 * The lines the matched rows are. The ones that stood keep their identity. One brought back from
 * `gone` keeps its own unless a line of the table holds it, and one the text made takes an id no
 * line holds, standing or gone. None takes the id of a line that stood, even one that just left,
 * because the owner finds what a line carries by the id it was drawn under.
 */
function bulkLinesOf(
    rows: readonly RequestLine[],
    standing: readonly KeyValueLine[],
    gone: readonly KeyValueLine[],
): KeyValueLine[] {
    const stood: ReadonlySet<KeyValueLine> = new Set(standing);
    const taken = new Set(standing.map((line) => line.id));
    let next = Number(nextLineId([...standing, ...gone]));

    function freshId(): string {
        next += 1;

        return String(next - 1);
    }

    return rows.map((row) => {
        if (!isBulkRow(row)) {
            return { disabled: !row.enabled, id: freshId(), name: row.key, value: row.value };
        }

        const said = spelledLine(row);

        if (stood.has(row.line)) {
            return said;
        }

        if (taken.has(said.id)) {
            return { ...said, id: freshId() };
        }

        taken.add(said.id);

        return said;
    });
}

/**
 * The lines a bulk text spells, each one the line that was: the same one when its pair did not
 * change, the one with its name when the value did, one that `gone` still holds when the text
 * brings it back. A line keeps its id, description and meta, so a pass through the bulk text
 * loses nothing the table held; a name the table never had arrives as a new line. What the text
 * leaves out is not lost: it comes back in `gone`, to be offered again to the next change.
 *
 * The lines the text still spells as it did, at the start and at the end, are not read again:
 * a `key:value` cannot say every line (a value with a break, a key with a colon, a space at the
 * end, a key that starts with `//`), and the ones nobody touched must not be rewritten into
 * what it can. Only the text between them is read.
 */
export function linesOfBulk(
    text: string,
    previous: readonly KeyValueLine[],
    gone: readonly KeyValueLine[] = [],
): { gone: KeyValueLine[]; lines: KeyValueLine[] } {
    const { head, middle, tail } = unchangedEdges(text, previous.map(bulkSpellingOf), '\n');
    const tailFrom = previous.length - tail;
    const spelled = middle
        .split('\n')
        .map((row) => row.trim())
        .filter((row) => row !== '')
        .map((row) => {
            const { disabled, key, value } = lineOfBulkRow(row);

            return { enabled: !disabled, key, value };
        });
    const matched = matchedRequestLines(
        spelled,
        bulkRowsOf(previous.slice(head, tailFrom)),
        bulkRowsOf(gone),
    );

    return {
        gone: matched.gone.map((row) => row.line),
        lines: [
            ...previous.slice(0, head),
            ...bulkLinesOf(matched.lines, previous, gone),
            ...previous.slice(tailFrom),
        ],
    };
}
