import { describe, expect, it } from 'vitest';

import type { Span } from '../../src/clash/clash-spans.js';
import { unitsOf, type ClashUnit } from '../../src/clash/clash-units.js';
import { placeUnseen } from '../../src/clash/unseen-units.js';
import { mergeFile } from '../../src/file/merge-file.js';

const INPUT = {
    path: 'workspaces/w/collections/c/login.yaml',
    base: 'method: GET\n',
    ours: 'method: PUT\n',
    theirs: 'method: POST\n',
};

const HEADER = { key: 'X-Canal', value: 'web' };

/** A row that reads the same on both sides, as one that hides what sets them apart does. */
const SAME_ROW: ClashUnit = {
    id: 'headers/X-Canal#0',
    conflict: {
        id: 'headers/X-Canal#0',
        path: ['headers', 'X-Canal#0'],
        shape: 'row',
        base: null,
        ours: { value: HEADER },
        theirs: { value: HEADER },
    },
    both: false,
    asks: '',
};

describe('a place for a question that changes no line (unseen-units)', () => {
    it('puts it at the end of the part its key reads under', () => {
        const spans = new Map<string, Span[]>([
            ['url', []],
            ['headers', []],
        ]);
        const mine = [{ name: 'url', lines: [{ text: 'GET /a' }] }];

        placeUnseen(unitsOf(mergeFile(INPUT).conflicts), spans, mine);

        expect(spans.get('url')).toEqual([{ units: ['method'], start: 1, end: 1, theirs: [] }]);
        expect(spans.get('headers')).toEqual([]);
    });

    it('puts a row its part does not show at the end of that part', () => {
        const spans = new Map<string, Span[]>([['headers', []]]);
        const mine = [{ name: 'headers', lines: [{ text: 'Accept: */*' }] }];

        placeUnseen([SAME_ROW], spans, mine);

        expect(spans.get('headers')).toEqual([
            { units: [SAME_ROW.id], start: 1, end: 1, theirs: [] },
        ]);
    });

    it('answers a row along with what already stands over its line', () => {
        const held = { units: ['other'], start: 0, end: 1, theirs: [] };
        const spans = new Map<string, Span[]>([['headers', [held]]]);
        const mine = [{ name: 'headers', lines: [{ text: 'X-Canal: web' }] }];

        placeUnseen([SAME_ROW], spans, mine);

        expect(spans.get('headers')).toEqual([{ ...held, units: ['other', SAME_ROW.id] }]);
    });

    it('joins only what stands over its line, and leaves the rest', () => {
        const over = { units: ['other'], start: 0, end: 1, theirs: [] };
        const apart = { units: ['further'], start: 2, end: 3, theirs: [] };
        const spans = new Map<string, Span[]>([['headers', [over, apart]]]);
        const mine = [{ name: 'headers', lines: [{ text: 'X-Canal: web' }] }];

        placeUnseen([SAME_ROW], spans, mine);

        expect(spans.get('headers')).toEqual([{ ...over, units: ['other', SAME_ROW.id] }, apart]);
    });

    it('goes before what stands further down its part', () => {
        const apart = { units: ['further'], start: 1, end: 2, theirs: [] };
        const spans = new Map<string, Span[]>([['headers', [apart]]]);
        const mine = [
            { name: 'headers', lines: [{ text: 'X-Canal: web' }, { text: 'Accept: a' }] },
        ];

        placeUnseen([SAME_ROW], spans, mine);

        expect(spans.get('headers')?.map((span) => span.units)).toEqual([
            [SAME_ROW.id],
            ['further'],
        ]);
    });

    it('starts the part that only the other side has, which ours has no line of', () => {
        const spans = new Map<string, Span[]>([['headers', []]]);
        const units = unitsOf(
            mergeFile({
                path: INPUT.path,
                base: 'headers:\n  - key: a\nurl: /a\n',
                ours: 'url: /a\n',
                theirs: 'headers: []\nurl: /a\n',
            }).conflicts,
        );

        placeUnseen(units, spans, [{ name: 'url', lines: [{ text: '/a' }] }]);

        expect(spans.get('headers')).toEqual([
            { units: ['headers'], start: 0, end: 0, theirs: [] },
        ]);
    });

    it('still places a question over a whole file that reads as no part at all', () => {
        const spans = new Map<string, Span[]>();
        const units = unitsOf(
            mergeFile({ path: INPUT.path, base: 'a: [\n', ours: '{}\n', theirs: '{ }\n' })
                .conflicts,
        );

        placeUnseen(units, spans, []);

        expect([...spans.values()]).toEqual([[{ units: [''], start: 0, end: 0, theirs: [] }]]);
    });
});
