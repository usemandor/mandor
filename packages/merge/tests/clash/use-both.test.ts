import { describe, expect, it } from 'vitest';

import type { ClashRow } from '../../src/clash/clash-reading.js';
import { clashText } from '../../src/clash/clash-text.js';
import { openClash, type OpenedClash } from '../../src/clash/read-clash.js';
import type { Picks } from '../../src/clash/text-with.js';
import { readParts } from '../../src/parts/read-parts.js';

type Clash = Extract<ClashRow, { units: string[] }>;

const ITEM = 'workspaces/w/collections/c/pedido.yaml';
const CONNECTION = 'workspaces/w/connections/salas.yaml';
const ENVIRONMENT = 'workspaces/w/environments/qa.yaml';

type Sides = { path?: string; base: string; ours: string; theirs: string };

function file(...lines: string[]): string {
    return ['kind: request', 'name: pedido', ...lines, ''].join('\n');
}

function opened({ path = ITEM, base, ours, theirs }: Sides): OpenedClash {
    const read = openClash({ path, base, ours, theirs });

    if (read === undefined) {
        throw new Error('nothing to ask');
    }

    return read;
}

function clashesOf(read: OpenedClash): Clash[] {
    return read.parts.flatMap((part) => part.rows.flatMap((row) => ('units' in row ? [row] : [])));
}

function bothOfAll(read: OpenedClash): Picks {
    return Object.fromEntries(read.units.map(({ id }) => [id, 'both' as const]));
}

/** What is written with both kept everywhere, checked to be what the result shows. */
function written(sides: Sides): string {
    const { path = ITEM, base, ours, theirs } = sides;
    const read = opened(sides);
    const picks = bothOfAll(read);
    const text = clashText({ path, base, ours, theirs }, picks) ?? '';

    for (const part of read.resultOf(picks)) {
        expect(readParts(path, text)).toContainEqual(part);
    }

    return text;
}

function list(key: string, value: string, ...rest: string[]): string[] {
    return [`${key}:`, `  - key: Accept`, `    value: ${value}`, ...rest];
}

describe('keeping both rows of a clash', () => {
    it.each(['headers', 'query'])('leaves two rows of %s, mine first, with all theirs', (key) => {
        const sides = {
            base: file(...list(key, 'one')),
            ours: file(...list(key, 'two', '    description: mine')),
            theirs: file(...list(key, 'three', '    enabled: false', '    schema: s')),
        };

        expect(clashesOf(opened(sides)).map((clash) => clash.canBoth)).toEqual([true]);
        expect(written(sides)).toBe(
            file(
                ...list(key, 'two', '    description: mine'),
                '  - key: Accept',
                '    value: three',
                '    enabled: false',
                '    schema: s',
            ),
        );
    });

    it('is offered for a row both added, in a connection too', () => {
        const head = ['id: salas', 'name: salas', 'transport: websocket', 'url: ws://x'];
        const text = (...params: string[]) => [...head, ...params, ''].join('\n');
        const sides = {
            path: CONNECTION,
            base: text('params: []'),
            ours: text(...list('params', 'mine')),
            theirs: text(...list('params', 'theirs')),
        };

        expect(clashesOf(opened(sides)).map((clash) => clash.canBoth)).toEqual([true]);
        expect(written(sides).match(/key: Accept/gu)).toHaveLength(2);
    });

    it('leaves two fields of a form', () => {
        const body = (value: string) =>
            file(
                'body:',
                '  type: urlencoded',
                '  fields:',
                '    - key: a',
                `      value: ${value}`,
            );
        const sides = { base: body('1'), ours: body('2'), theirs: body('3') };

        expect(clashesOf(opened(sides)).map((clash) => clash.canBoth)).toEqual([true]);
        expect(written(sides).match(/- key: a/gu)).toHaveLength(2);
    });

    it('gives the second of two examples a name of its own', () => {
        const example = (body: string) =>
            file(
                'examples:',
                '  - name: ok',
                '    status: "200"',
                '    contentType: text/plain',
                `    body: ${body}`,
            );
        const sides = { base: example('a'), ours: example('b'), theirs: example('c') };

        expect(clashesOf(opened(sides)).map((clash) => clash.canBoth)).toEqual([true]);
        expect(written(sides).match(/name: ok.*/gu)).toEqual(['name: ok', 'name: ok 2']);
    });
});

describe('where one is all there can be', () => {
    function offered(sides: Sides): boolean[] {
        return clashesOf(opened(sides)).map((clash) => clash.canBoth);
    }

    it('does not offer both for a variable, and shows no secret of it', () => {
        const environment = (value: string, secret: boolean) =>
            [
                'id: qa',
                'name: QA',
                'variables:',
                '  - name: token',
                `    value: ${value}`,
                `    secret: ${String(secret)}`,
                '',
            ].join('\n');
        const sides = {
            path: ENVIRONMENT,
            base: environment('a', false),
            ours: environment('hidden-mine', true),
            theirs: environment('hidden-theirs', true),
        };
        const read = opened(sides);

        expect(offered(sides)).toEqual([false]);
        expect(JSON.stringify([read.parts, read.resultOf(bothOfAll(read))])).not.toContain(
            'hidden',
        );
    });

    it('does not offer it for a path param, the url or a row one side removed', () => {
        const param = (value: string) => file(...list('pathParams', value));
        const url = (value: string) => file(`url: /${value}`);
        const headers = file(...list('headers', 'one'));

        expect(offered({ base: param('1'), ours: param('2'), theirs: param('3') })).toEqual([
            false,
        ]);
        expect(offered({ base: url('a'), ours: url('b'), theirs: url('c') })).toEqual([false]);
        expect(
            offered({ base: headers, ours: file('headers: []'), theirs: headers + '    x: 1\n' }),
        ).toEqual([false]);
    });
});

/** The same numbers on every run, so a case that fails is the same case tomorrow. */
function dice(seed: number): (faces: number) => number {
    let state = seed;

    return (faces) => {
        state = (state * 48_271) % 2_147_483_647;

        return state % faces;
    };
}

function headerRows(roll: (faces: number) => number, from: readonly string[]): string[] {
    return from.flatMap((row) => {
        const change = roll(6);
        const [key = ''] = row.split('=');

        if (change === 0) {
            return [];
        }

        const added = change === 1 ? [`X-${String(roll(3))}=${String(roll(9))}`] : [];

        return [change < 5 ? `${key}=${String(roll(9))}` : row, ...added];
    });
}

function headerFile(rows: readonly string[]): string {
    const lines = rows.flatMap((row) => {
        const [key = '', value = ''] = row.split('=');

        return [`  - key: ${key}`, `    value: "${value}"`];
    });

    return file('headers:', ...lines);
}

function textsOf(read: OpenedClash, picks: Picks): string[] {
    return read.resultOf(picks).flatMap((part) => part.lines.map((line) => line.text));
}

/** Both kept everywhere it is offered: what ours alone gives, and every line theirs had there. */
function expectNothingLost(seed: number): number {
    const roll = dice(seed);
    const rows = ['Accept=1', 'Accept=2', 'Host=1', 'X-A=1', 'X-B=1'];
    const sides = {
        base: headerFile(rows),
        ours: headerFile(headerRows(roll, rows)),
        theirs: headerFile(headerRows(roll, rows)),
    };
    const read = openClash({ path: ITEM, ...sides });

    if (read === undefined) {
        return 0;
    }

    const kept = clashesOf(read).filter((clash) => clash.canBoth);
    const picks = Object.fromEntries(
        kept.flatMap((clash) => clash.units.map((id) => [id, 'both' as const])),
    );
    const theirs = kept.flatMap((clash) => clash.theirs.map((line) => line.text));
    const expected = [...textsOf(read, {}), ...theirs];

    expect(textsOf(read, picks).sort(), `seed ${String(seed)}`).toEqual(expected.sort());

    return kept.length;
}

describe('any rows with both kept', () => {
    it('lose no line and make none up', () => {
        let kept = 0;

        for (let seed = 1; seed < 300; seed += 1) {
            kept += expectNothingLost(seed);
        }

        expect(kept).toBeGreaterThan(100);
    });
});
