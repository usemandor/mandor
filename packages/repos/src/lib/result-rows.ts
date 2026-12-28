import type { ConflictDetail, ConflictLine, ConflictResultPart } from '@mandor/ipc';

import { drawnParts, keptBy, type Picked, pickOf } from './clashes.js';
import type { FlatRow } from './flat-row.js';

function written(line: ConflictLine): string {
    return `${line.secret === true ? 's' : 'p'}${line.text}`;
}

/** Whether what the blocks keep, read top to bottom, is line for line what will be written. */
export function matchesResult(detail: ConflictDetail, picked: Picked): boolean {
    const kept = drawnParts(detail).flatMap((part) =>
        part.rows.flatMap((row) =>
            'units' in row ? keptBy(row, pickOf(row.units, picked) ?? 'ours') : [row.line],
        ),
    );
    const result = detail.result.flatMap((part) => part.lines);

    return (
        kept.length === result.length &&
        kept.every((line, at) => written(line) === written(result[at] ?? { text: '' }))
    );
}

/** The result on its own, part by part, as it will be written. */
export function plainRows(result: readonly ConflictResultPart[]): FlatRow[] {
    return result.flatMap((part) => [
        { kind: 'part', key: part.name, name: part.name } satisfies FlatRow,
        ...part.lines.map((line, at): FlatRow => ({
            kind: 'line',
            key: `${part.name}:${String(at)}`,
            line,
            at: at + 1,
            added: false,
        })),
    ]);
}
