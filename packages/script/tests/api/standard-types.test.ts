import { describe, expect, it } from 'vitest';

import { globalEntry, mandorEntry } from '../../src/api/api-entry.js';
import { GLOBAL_API } from '../../src/api/global-api.js';
import { STANDARD_NAMES } from '../../src/api/script-api.js';
import { CLASS_MEMBERS, VALUE_TYPES } from '../../src/api/standard-types.js';

describe('the names of JavaScript the editor knows', () => {
    it('names each one the guest hands over', () => {
        const owners = new Set(GLOBAL_API.map(({ owner }) => owner));

        expect([...owners].sort()).toEqual([...STANDARD_NAMES].sort());
        expect(GLOBAL_API.every(({ scope }) => scope === 'global')).toBe(true);
    });

    it('tells a name of JavaScript from one of mandor that reads the same', () => {
        const global = globalEntry('crypto', 'crypto.randomUUID', '(): string');
        const own = mandorEntry('crypto', 'crypto.hash', '(): string', ['data']);

        expect([global.scope, own.scope]).toEqual(['global', 'mandor']);
        expect(own.parameters).toEqual([{ name: 'data', docKey: 'script.param.crypto.hash.data' }]);
    });

    it('declares what each class holds, and the types the signatures name', () => {
        const classes = GLOBAL_API.filter(({ signature }) => signature.startsWith('new '));
        const held = GLOBAL_API.filter(({ members }) => members !== undefined);

        expect(held).toEqual(classes);
        expect(classes.map(({ name }) => name).sort()).toEqual(Object.keys(CLASS_MEMBERS).sort());
        expect(VALUE_TYPES.join()).toContain('interface MandorDigest');
    });
});
