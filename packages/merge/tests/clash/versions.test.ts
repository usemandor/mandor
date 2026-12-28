import { describe, expect, it } from 'vitest';

import { clashText } from '../../src/clash/clash-text.js';
import { someUnitsOf, type SomeUnits } from '../../src/clash/clash-units.js';
import { heldValues, versionsOf } from '../../src/clash/versions.js';
import { mergeFile, type FileInput } from '../../src/file/merge-file.js';
import { readParts } from '../../src/parts/read-parts.js';

const PATH = 'workspaces/w/collections/c/login.yaml';

function file(method: string): string {
    return `name: &n Login\ndescription: *n\nmethod: ${method}\nurl: /login\n`;
}

function asked(input: FileInput): SomeUnits {
    const units = someUnitsOf(mergeFile(input).conflicts);

    if (units === undefined) {
        throw new Error('the two sides ask nothing');
    }

    return units;
}

describe('reading a file under any choice of sides (versions)', () => {
    it('reads what would be written from a file its values cannot stand for', () => {
        const input = { path: PATH, base: file('GET'), ours: file('PUT'), theirs: file('POST') };
        const version = versionsOf(input, asked(input), heldValues(input)).read;

        for (const picks of [{}, { method: 'theirs' } as const]) {
            expect(version(picks)).toEqual(readParts(PATH, clashText(input, picks)));
        }
    });

    it('reads what would be written where the side picked is no longer a map', () => {
        const input = { path: PATH, base: 'name: a\n', ours: 'name: b\n', theirs: '- c\n' };
        const units = asked(input);
        const version = versionsOf(input, units, heldValues(input)).read;
        const picks = Object.fromEntries(units.map((unit) => [unit.id, 'theirs' as const]));

        expect(version(picks)).toEqual(readParts(PATH, clashText(input, picks)));
    });
});
