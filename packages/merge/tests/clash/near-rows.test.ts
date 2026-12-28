import { describe, expect, it } from 'vitest';

import { openClash } from '../../src/clash/read-clash.js';
import type { ClashRow } from '../../src/clash/clash-reading.js';

function variables(values: readonly string[]): string {
    return `variables:\n${values.map((value) => `  - name: A\n    value: ${value}\n`).join('')}`;
}

/** Headers whose names start with spaces, so each line reads as going on from the one above. */
function hanging(last: number): string {
    const rows = [
        ['a', 1],
        ['b', 1],
        ['c', last],
    ];

    return `headers:\n${rows.map(([key, value]) => `  - key: "  ${String(key)}"\n    value: ${String(value)}\n`).join('')}`;
}

function rowsOf(path: string, base: string, ours: string, theirs: string): ClashRow[] | undefined {
    return openClash({ path, base, ours, theirs })?.parts[0]?.rows;
}

/** A unit is read beside its neighbour rows (near-rows), and further when that is not enough. */
describe('where a unit of a long list shows', () => {
    it('reads on while the rows ahead read the same as the one removed', () => {
        // `3` and `"3"` read the same, so the row removed first shows as the last of them.
        const rows = rowsOf(
            'workspaces/w/environments/e.yaml',
            variables(['1', '"3"', '"3"', '"3"']),
            variables(['3', '"3"', '"3"', '"3"']),
            variables(['"3"', '"3"', '"3"']),
        );

        expect(rows?.map((row) => 'units' in row)).toEqual([false, false, false, true]);
    });

    it('reads back to the row a hanging line goes on from', () => {
        const rows = rowsOf(
            'workspaces/w/collections/c/login.yaml',
            hanging(1),
            hanging(2),
            hanging(3),
        );

        expect(rows).toEqual([
            expect.objectContaining({
                units: ['headers/  c#0'],
                ours: [{ text: '  a: 1' }, { text: '  b: 1' }, expect.anything()],
            }),
        ]);
    });
});
