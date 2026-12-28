import { describe, expect, it } from 'vitest';

import type { ClashRow } from '../../src/clash/clash-reading.js';
import { readClash } from '../../src/clash/read-clash.js';

type Clash = Extract<ClashRow, { units: string[] }>;

const ITEM = 'workspaces/w/collections/c/login.yaml';
const ENVIRONMENT = 'workspaces/w/environments/qa.yaml';

function request(headers: string[]): string {
    return ['kind: request', 'name: login', 'method: GET', 'headers:', ...headers, ''].join('\n');
}

function channel(...extra: string[]): string[] {
    return ['  - key: X-Canal', '    value: web', ...extra.map((line) => `    ${line}`)];
}

function environment(value: string, enabled = true): string {
    return [
        'id: qa',
        'name: QA',
        'variables:',
        '  - name: baseUrl',
        `    value: ${value}`,
        `    enabled: ${String(enabled)}`,
        '    secret: false',
        '',
    ].join('\n');
}

function clashes(path: string, base: string, ours: string, theirs: string): Clash[] {
    const read = readClash({ path, base, ours, theirs });

    return (read?.parts ?? []).flatMap((part) =>
        part.rows.flatMap((row) => ('units' in row ? [row] : [])),
    );
}

function texts(lines: readonly { text: string }[]): string[] {
    return lines.map((line) => line.text);
}

describe('a clash inside a row of a list', () => {
    /** A field under the line of the row says nothing without the row it belongs to. */
    it.each([
        ['description', 'description: the old one', 'description: mine', 'description: theirs'],
        ['type', 'schema: string', 'schema: integer', 'schema: boolean'],
    ])('shows the row and the %s that sets the sides apart', (_field, was, mine, other) => {
        const [clash] = clashes(
            ITEM,
            request(channel(was)),
            request(channel(mine)),
            request(channel(other)),
        );

        expect(texts(clash?.ours ?? [])).toEqual(['X-Canal: web', `  ${mine}`]);
        expect(texts(clash?.theirs ?? [])).toEqual(['X-Canal: web', `  ${other}`]);
        expect(clash?.theirs[1]?.mark).toBeDefined();
        expect(clash?.theirs[0]?.mark).toBeUndefined();
    });

    it('marks the field only one side has', () => {
        const [clash] = clashes(
            ITEM,
            request(channel('description: was')),
            request(channel()),
            request(channel('description: theirs')),
        );

        expect(texts(clash?.ours ?? [])).toEqual(['X-Canal: web']);
        expect(texts(clash?.theirs ?? [])).toEqual(['X-Canal: web', '  description: theirs']);
        expect(clash?.theirs[1]?.mark).toEqual([0, '  description: theirs'.length]);
    });

    it('leaves a side that deleted the row empty, never a name with nothing', () => {
        const [clash] = clashes(
            ITEM,
            request(channel()),
            request([]),
            request(['  - key: X-Canal', '    value: mobile']),
        );

        expect(clash?.ours).toEqual([]);
        expect(texts(clash?.theirs ?? [])).toEqual(['X-Canal: mobile']);
    });

    it('reads a variable as its name and its value, never as a record', () => {
        const [clash] = clashes(
            ENVIRONMENT,
            environment('a.test'),
            environment('mine.test'),
            environment('theirs.test'),
        );

        expect(texts(clash?.ours ?? [])).toEqual(['baseUrl: mine.test']);
        expect(texts(clash?.theirs ?? [])).toEqual(['baseUrl: theirs.test']);
    });
});
