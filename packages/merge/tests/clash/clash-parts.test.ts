import { describe, expect, it } from 'vitest';

import { clashParts } from '../../src/clash/clash-parts.js';
import { someUnitsOf } from '../../src/clash/clash-units.js';
import { heldValues, versionsOf } from '../../src/clash/versions.js';
import { mergeFile } from '../../src/file/merge-file.js';

describe('the parts of a file in conflict', () => {
    it('puts a part only theirs would have where its question is', () => {
        const input = {
            path: 'a.yaml',
            base: 'name: a\nnote: x\n',
            ours: 'name: a\n',
            theirs: 'name: a\nnote: y\n',
        };
        const units = someUnitsOf(mergeFile(input).conflicts);

        if (units === undefined) {
            throw new Error('the two sides ask nothing');
        }

        const parts = clashParts(input, units, versionsOf(input, units, heldValues(input)));
        const note = parts.find((part) => part.name === 'note');

        expect(note?.rows).toEqual([
            { units: ['note'], ours: [], theirs: [{ text: 'y' }], canBoth: false },
        ]);
    });
});
