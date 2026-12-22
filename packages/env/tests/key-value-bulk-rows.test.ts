import { matchedRequestLines } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { bulkLinesOf, bulkRowsOf } from '../src/components/key-value/key-value-bulk-rows.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';

function line(
    id: string,
    name: string,
    value = '',
    extra: Partial<KeyValueLine> = {},
): KeyValueLine {
    return { disabled: false, id, name, value, ...extra };
}

type Said = { enabled: boolean; key: string; value: string };

/** What the bulk text says of a pair: the key, the value and whether the line is commented out. */
function said(key: string, value: string, enabled = true): Said {
    return { enabled, key, value };
}

/** The lines a text of pairs makes of a table that holds `standing` and has let `gone` go. */
function linesOf(
    spelled: readonly Said[],
    standing: readonly KeyValueLine[],
    gone: readonly KeyValueLine[] = [],
): KeyValueLine[] {
    const matched = matchedRequestLines(spelled, bulkRowsOf(standing), bulkRowsOf(gone));

    return bulkLinesOf(matched.lines, standing, gone);
}

describe('the lines of a table as rows of a bulk text', () => {
    it('reads a line as the row it is, switched on unless the line is disabled', () => {
        const rows = bulkRowsOf([line('0', 'a', '1'), line('1', 'b', '2', { disabled: true })]);

        expect(rows.map(({ enabled, key, value }) => ({ enabled, key, value }))).toEqual([
            { enabled: true, key: 'a', value: '1' },
            { enabled: false, key: 'b', value: '2' },
        ]);
    });

    it('keeps the line it came from, so what the table holds is never read twice', () => {
        const lines = [line('0', 'a', '1', { description: 'uno' })];
        const [row] = bulkRowsOf(lines);

        expect(row?.line).toBe(lines[0]);
    });
});

describe('the lines a bulk text leaves in the table', () => {
    it('gives back the same lines, by reference, when the text says what they said', () => {
        const standing = [line('0', 'a', '1'), line('1', 'b', '2', { disabled: true })];
        const lines = linesOf([said('a', '1'), said('b', '2', false)], standing);

        expect(lines).toHaveLength(2);
        expect(lines[0]).toBe(standing[0]);
        expect(lines[1]).toBe(standing[1]);
    });

    it('keeps the id, the description and the meta of a line whose value or switch changed', () => {
        const kept = line('3', 'a', '1', { description: 'uno', meta: { type: 'number' } });
        const [changed] = linesOf([said('a', '2', false)], [kept]);

        expect(changed).toEqual({ ...kept, disabled: true, value: '2' });
    });

    it('gives a new line the next id after every line of the table, the ones that went too', () => {
        const [, fresh] = linesOf(
            [said('a', '1'), said('new', '9')],
            [line('0', 'a', '1')],
            [line('5', 'b', '2')],
        );

        expect(fresh).toEqual({ disabled: false, id: '6', name: 'new', value: '9' });
    });

    it('brings a line back under its own id when no other line holds it', () => {
        const gone = line('5', 'b', '2', { description: 'dos' });
        const lines = linesOf([said('a', '1'), said('b', '2')], [line('0', 'a', '1')], [gone]);

        expect(lines[1]).toBe(gone);
    });

    it('gives a line brought back a new id when another line has taken its own', () => {
        const gone = line('1', 'b', '2', { description: 'dos' });
        const lines = linesOf(
            [said('a', '1'), said('b', '2'), said('c', '3')],
            [line('0', 'a', '1'), line('1', 'c', '3')],
            [gone],
        );

        expect(lines.map((each) => each.id)).toEqual(['0', '2', '1']);
        expect(lines[1]).toEqual({ ...gone, id: '2' });
    });

    it('does not give a line brought back the id of a line that left in the same change', () => {
        const gone = line('1', 'b', '2', { description: 'dos' });
        const lines = linesOf([said('b', '7')], [line('1', 'c', '3')], [gone]);

        expect(lines).toEqual([{ ...gone, id: '2', value: '7' }]);
    });
});
