import { describe, expect, it } from 'vitest';

import type { ClashReading, ClashRow } from '../../src/clash/clash-reading.js';
import { readClash } from '../../src/clash/read-clash.js';
import type { Picks } from '../../src/clash/text-with.js';
import { contentWith, requestText } from '../fixtures/request-text.js';

const PATH = 'workspaces/w/collections/c/login.yaml';

const BASE = requestText();
const OURS = requestText({
    method: 'PUT',
    content: contentWith({ 1: '  "user": "mine",', 4: '  "y": 3' }),
});
const THEIRS = requestText({
    method: 'PATCH',
    secondAccept: 'text/xml',
    content: contentWith({ 1: '  "user": "other",' }),
});

type Clash = Extract<ClashRow, { units: string[] }>;

function reading(picks: Picks = {}, ours: string | null = OURS): ClashReading {
    const read = readClash({ path: PATH, base: BASE, ours, theirs: THEIRS }, picks);

    if (read === undefined) {
        throw new Error('nothing to ask');
    }

    return read;
}

function clashesOf(read: ClashReading): Clash[] {
    return read.parts.flatMap((part) => part.rows.flatMap((row) => ('units' in row ? [row] : [])));
}

function textsOf(lines: readonly { text: string }[]): string[] {
    return lines.map((line) => line.text);
}

function resultOf(read: ClashReading): string[] {
    return read.result.flatMap((part) => textsOf(part.lines));
}

describe('a file in conflict as a person reads it', () => {
    it('shows each clash where it sits, with both sides', () => {
        const clashes = clashesOf(reading());

        expect(clashes.map(({ ours, theirs }) => [textsOf(ours), textsOf(theirs)])).toEqual([
            [['PUT {{host}}/login'], ['PATCH {{host}}/login']],
            [['  "user": "mine",'], ['  "user": "other",']],
        ]);
        // Both sides of the body say `user`: kept together they would name it twice.
        expect(clashes.map((clash) => clash.canBoth)).toEqual([false, false]);
    });

    it('leaves out what the file says of itself while nothing asks about it', () => {
        const names = reading().parts.map((part) => part.name);

        expect(names).not.toContain('name');
        expect(reading().result.map((part) => part.name)).toEqual(names);
    });

    it('marks what joined by itself, from either side', () => {
        const merged = reading().parts.flatMap((part) =>
            part.rows.flatMap((row) => ('line' in row && row.merged ? [row.line.text] : [])),
        );

        expect(merged).toEqual(['Accept: text/xml', '  "y": 3']);
    });

    it('marks the words that set the two sides apart', () => {
        const [method] = clashesOf(reading());
        const mark = method?.theirs[0]?.mark ?? [0, 0];

        expect(method?.theirs[0]?.text.slice(...mark)).toBe('PATCH');
    });

    it('gives the result with ours where nothing is picked and the side picked elsewhere', () => {
        const [method, body] = clashesOf(reading()).map((clash) => clash.units[0] ?? '');

        expect(resultOf(reading())).toContain('PUT {{host}}/login');
        expect(resultOf(reading({ [method ?? '']: 'theirs' }))).toContain('PATCH {{host}}/login');
        expect(resultOf(reading({ [body ?? '']: 'theirs' }))).toContain('  "user": "other",');
        expect(resultOf(reading({ [body ?? '']: 'both' }))).not.toContain('  "user": "other",');
    });

    it('says which side deleted a file the other one changed, and shows what is left', () => {
        const read = reading({}, null);
        const picked = reading({ [read.units[0]?.id ?? '']: 'theirs' }, null);

        expect(read.gone).toBe('ours');
        expect(read.parts.map((part) => part.name)).toContain('headers');
        expect(resultOf(read)).toEqual([]);
        expect(resultOf(picked)).toContain('PATCH {{host}}/login');
    });

    it('answers two questions that share a line with one choice', () => {
        const ours = requestText({ method: 'PUT' }).replace('/login', '/mine');
        const theirs = requestText({ method: 'PATCH' }).replace('/login', '/other');
        const read = readClash({ path: PATH, base: BASE, ours, theirs });
        const [clash, ...more] = read === undefined ? [] : clashesOf(read);

        expect(more).toEqual([]);
        expect(clash?.units).toHaveLength(2);
        expect(textsOf(clash?.theirs ?? [])).toEqual(['PATCH {{host}}/other']);
    });

    it('shows by name on both sides a secret that has a value on each', () => {
        const variable = (value: string): string =>
            `variables:\n  - name: token\n    value: ${value}\n    secret: true\n`;
        const read = readClash({
            path: 'workspaces/w/environments/qa.yaml',
            base: variable('a'),
            ours: variable('b'),
            theirs: variable('c'),
        });
        const [clash] = read === undefined ? [] : clashesOf(read);

        const named = [{ text: 'token', secret: true }];

        expect(clash).toMatchObject({
            units: ['variables/token#0'],
            ours: named,
            theirs: named,
        });
        expect(JSON.stringify(read?.parts)).not.toMatch(/"text":"[^"]*[abc]"/u);
    });

    it('is nothing once the two sides ask nothing', () => {
        expect(readClash({ path: PATH, base: BASE, ours: OURS, theirs: BASE })).toBeUndefined();
    });

    it('heads no part that has nothing under it', () => {
        const file = (url: string): string => `id: s\nname: S\nurl: ${url}\nenvironmentId: null\n`;
        const reading = readClash({
            path: 'workspaces/w/connections/s.yaml',
            base: file('/a'),
            ours: file('/b'),
            theirs: file('/c'),
        });

        expect(reading?.parts.map((part) => part.name)).toEqual(['url']);
        expect(reading?.result.map((part) => part.name)).toEqual(['url']);
    });
});
