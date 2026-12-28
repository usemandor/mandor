import type { DiffPart } from '@mandor/merge';
import { describe, expect, it } from 'vitest';

import { shownClash, shownDiff } from '../../src/repo/shown-parts.js';

const ID: DiffPart = { name: 'id', rows: [{ kind: 'added', line: { text: 'a1' }, after: 1 }] };
const NAME: DiffPart = { name: 'name', rows: [{ kind: 'added', line: { text: 'QA' }, after: 2 }] };
const KEPT_NAME: DiffPart = { name: 'name', rows: [{ kind: 'same', line: { text: 'QA' } }] };

const NAMES = {
    before: new Map([['old', 'Borrar']]),
    after: new Map([['list', 'Listar']]),
};

describe('a comparison as a person reads it (shown-parts)', () => {
    it('says an order by the names of what it orders, without the dash', () => {
        const order: DiffPart = {
            name: 'order',
            rows: [
                { kind: 'removed', line: { text: '- old' }, before: 1, mark: [0, 3] },
                { kind: 'added', line: { text: '- list' }, after: 1, mark: [0, 3] },
                { kind: 'same', line: { text: '- lost.md' }, before: 2, after: 2 },
            ],
        };

        expect(shownDiff([order], NAMES)).toEqual([
            {
                name: 'order',
                rows: [
                    { kind: 'removed', line: { text: 'Borrar' }, before: 1 },
                    { kind: 'added', line: { text: 'Listar' }, after: 1 },
                    { kind: 'same', line: { text: 'lost' }, before: 2, after: 2 },
                ],
            },
        ]);
    });

    it('leaves the identifier out unless it is all that changed', () => {
        expect(shownDiff([ID, NAME], NAMES)).toEqual([NAME]);
        expect(shownDiff([ID, KEPT_NAME], NAMES)).toEqual([ID, KEPT_NAME]);
    });
});

describe('a clash as a person reads it (shown-parts)', () => {
    const id = { name: 'id', rows: [{ line: { text: 'a1' } }] };
    const order = {
        name: 'order',
        rows: [
            { line: { text: '- list' } },
            {
                units: ['order'],
                ours: [{ text: '- old', mark: [2, 5] as [number, number] }],
                theirs: [{ text: '- gone' }],
                canBoth: false,
            },
        ],
    };
    const names = new Map([
        ['list', 'Listar'],
        ['old', 'Borrar'],
    ]);

    it('names what an order lists, on both sides and in the result, and drops the identifier', () => {
        const result = [
            { name: 'id', lines: [{ text: 'a1' }] },
            { name: 'order', lines: [{ text: '- list' }] },
        ];

        expect(shownClash({ parts: [id, order], result }, names)).toEqual({
            parts: [
                {
                    name: 'order',
                    rows: [
                        { line: { text: 'Listar' } },
                        {
                            units: ['order'],
                            ours: [{ text: 'Borrar' }],
                            theirs: [{ text: 'gone' }],
                            canBoth: false,
                        },
                    ],
                },
            ],
            result: [{ name: 'order', lines: [{ text: 'Listar' }] }],
        });
    });

    it('keeps an identifier that has to be picked, or that is all there is', () => {
        const asked = {
            name: 'id',
            rows: [{ units: ['id'], ours: [], theirs: [], canBoth: false }],
        };
        const both = { parts: [asked, order], result: [] };

        expect(shownClash(both, names).parts.map((part) => part.name)).toEqual(['id', 'order']);
        expect(shownClash({ parts: [id], result: [] }, names).parts).toEqual([id]);
    });
});
