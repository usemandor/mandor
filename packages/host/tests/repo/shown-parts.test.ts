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

    it.each(['origin', 'importOrigin'])('keeps of %s only the format it came in', (name) => {
        const kind = { kind: 'added', line: { text: 'kind: postman' }, after: 3 } as const;
        const trace = ['sourceId: a1', 'fingerprint: all=9f'].map(
            (text) => ({ kind: 'added', line: { text }, after: 4 }) as const,
        );
        const came: DiffPart = { name, rows: [kind, ...trace] };

        expect(shownDiff([NAME, came], NAMES)).toEqual([NAME, { name, rows: [kind] }]);
        expect(shownDiff([NAME, { name, rows: [...trace] }], NAMES)).toEqual([NAME]);
        expect(shownDiff([KEPT_NAME, { name, rows: [...trace] }], NAMES)).toEqual([
            KEPT_NAME,
            { name, rows: [...trace] },
        ]);
    });

    it('leaves a line that only looks like a trace in the part a person wrote', () => {
        const body: DiffPart = {
            name: 'body',
            rows: [{ kind: 'added', line: { text: 'fingerprint: mine' }, after: 1 }],
        };

        expect(shownDiff([body], NAMES)).toEqual([body]);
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

    it('drops the trace of an import, and keeps it where it has to be picked', () => {
        const kind = { line: { text: 'kind: postman' } };
        const trace = { line: { text: 'fingerprint: all=9f' } };
        const came = { name: 'origin', rows: [kind, trace] };
        const result = [{ name: 'origin', lines: [kind.line, trace.line] }];
        const block = { units: ['origin'], ours: [trace.line], theirs: [], canBoth: false };
        const asked = { name: 'origin', rows: [trace, block] };

        expect(shownClash({ parts: [came], result }, names)).toEqual({
            parts: [{ name: 'origin', rows: [kind] }],
            result: [{ name: 'origin', lines: [kind.line] }],
        });
        expect(shownClash({ parts: [asked], result }, names)).toEqual({ parts: [asked], result });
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
