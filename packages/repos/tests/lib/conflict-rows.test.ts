import { describe, expect, it } from 'vitest';

import { conflictRows, type FileView, firstClashAt } from '../../src/lib/conflict-rows.js';
import { clash, detailOf, line } from '../support/conflict-fixtures.js';

function view(overrides: Partial<FileView> = {}): FileView {
    return { picked: {}, resultView: false, resolved: false, opened: new Set(), ...overrides };
}

const LONG = Array.from({ length: 40 }, (_, at) => line(`line ${String(at)}`));

describe('the file as a flat list of rows (conflict-rows)', () => {
    it('shows both sides of a place nobody answered, each with its band', () => {
        const rows = conflictRows(detailOf(), view());

        expect(rows.map((row) => row.kind)).toEqual([
            'part',
            'band',
            'side',
            'side',
            'band',
            'part',
            'line',
        ]);
        expect(rows.at(-1)).toMatchObject({ added: true });
    });

    it('keeps only the side picked, and lets it change until the file is resolved', () => {
        const picked = { url: 'theirs' } as const;
        const open = conflictRows(detailOf(), view({ picked }));
        const closed = conflictRows(detailOf(), view({ picked, resolved: true }));

        expect(open[1]).toMatchObject({ kind: 'chosen', pick: 'theirs', changeable: true });
        expect(open[2]).toMatchObject({ kind: 'kept', line: { text: '/v3/users' } });
        expect(closed[1]).toMatchObject({ kind: 'chosen', changeable: false });
    });

    it('shows the result bare when the blocks would not say exactly that', () => {
        const picked = { url: 'theirs' } as const;
        const rows = conflictRows(detailOf(), view({ picked, resultView: true }));

        expect(rows.map((row) => row.kind)).toEqual(['part', 'line', 'part', 'line']);
        expect(rows[1]).toMatchObject({ line: { text: '/v2/users' }, added: false });
    });

    it('folds what did not change away from a place, and opens it when asked', () => {
        const detail = detailOf({
            parts: [{ name: 'body', rows: [...LONG, clash(['body'], ['a'], ['b'], true)] }],
        });
        const folded = conflictRows(detail, view());

        expect(folded[1]).toMatchObject({ kind: 'fold', count: 37, fold: 'body:0' });
        expect(folded.length).toBeLessThan(12);
        expect(firstClashAt(folded)).toBe(5);
        expect(conflictRows(detail, view({ opened: new Set(['body:0']) })).length).toBeGreaterThan(
            40,
        );
    });

    it('says a side with nothing deleted it', () => {
        const detail = detailOf({
            parts: [{ name: 'headers', rows: [clash(['h'], [], ['X-Canal: web'])] }],
        });
        const rows = conflictRows(detail, view());

        expect(rows[1]).toMatchObject({ kind: 'band', side: 'ours', deed: 'deleted' });
        expect(rows[2]).toMatchObject({ kind: 'absent', side: 'ours', deed: 'deleted' });
    });

    it('says a chosen side with nothing leaves the place deleted', () => {
        const detail = detailOf({
            parts: [{ name: 'headers', rows: [clash(['url'], [], ['X-Canal: web'])] }],
        });
        const rows = conflictRows(detail, view({ picked: { url: 'ours' } }));

        expect(rows[2]).toMatchObject({ kind: 'removed', part: 'headers' });
    });
});
