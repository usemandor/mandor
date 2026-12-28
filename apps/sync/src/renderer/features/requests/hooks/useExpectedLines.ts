import type { KeyValueLine } from '@mandor/env';
import { useRemembered } from '@mandor/ui';

import { linesOfRows, rowsOfLines, sameRows, type ExpectedRow } from '../lib/expected-lines.js';

/**
 * The lines of the table of what an example declares. The table holds lines and the example is
 * written from them: while one is being typed it may have no name yet, so the lines are the truth
 * and the example trails them. A line is its row, with all it says of itself, whatever its name
 * reads. When the example moves by another hand, the lines follow it.
 */
export function useExpectedLines(
    rows: readonly ExpectedRow[],
    onWrite: (rows: readonly ExpectedRow[]) => void,
    table = '',
) {
    // The tab keeps them: a line half written has no name the example could hold yet.
    const [editing, setEditing] = useRemembered(`expected:${table}`, {
        lines: linesOfRows(rows),
        sent: rows,
    });

    if (!sameRows(editing.sent, rows)) {
        setEditing({ lines: linesOfRows(rows), sent: rows });
    }

    function onLinesChange(next: readonly KeyValueLine[]): void {
        const written = rowsOfLines(next);

        setEditing({ lines: [...next], sent: written });

        if (!sameRows(written, rows)) {
            onWrite(written);
        }
    }

    return { lines: editing.lines, onLinesChange };
}
