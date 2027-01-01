import { describe, expect, it } from 'vitest';

import { changedEntries } from '../../src/lib/changed-entries.js';
import { diffEntries } from '../../src/lib/diff-entries.js';
import { DIFF, fileOf } from '../support/change-fixtures.js';

describe('what a change did, as it is listed', () => {
    it('puts each file under its place and keeps its place in the change', () => {
        const entries = changedEntries([
            fileOf({ name: 'one' }),
            fileOf({ kind: 'environment', name: 'prod', collection: '' }),
            fileOf({ name: 'two' }),
        ]);

        expect(
            entries.map((each) => (each.kind === 'place' ? each.area : String(each.at))),
        ).toEqual(['collections', '0', '2', 'environments', '1']);
        expect(entries[0]).toMatchObject({ collection: 'Users', workspace: 'Payments' });
    });

    it('keeps the models and their folders together, under the models', () => {
        const entries = changedEntries([
            fileOf({ kind: 'model', name: 'Order', collection: '' }),
            fileOf({ kind: 'modelFolder', name: 'sales', collection: '' }),
        ]);

        expect(entries.map((each) => (each.kind === 'place' ? each.area : each.file.kind))).toEqual(
            ['models', 'model', 'modelFolder'],
        );
    });

    it('keeps the gRPC definitions together, under their own place', () => {
        const entries = changedEntries([fileOf({ kind: 'definition', name: 'Echo' })]);

        expect(entries[0]).toMatchObject({ kind: 'place', area: 'definitions', collection: '' });
    });

    it('draws the parts that have lines under their names, flat', () => {
        const parts = DIFF.parts ?? [];

        expect(diffEntries(parts).map((each) => each.kind)).toEqual([
            'part',
            'line',
            'line',
            'line',
        ]);
        expect(diffEntries([{ name: '', rows: parts[0]?.rows ?? [] }])).toHaveLength(3);
        expect(diffEntries([{ name: 'url', rows: [] }])).toEqual([]);
    });
});
