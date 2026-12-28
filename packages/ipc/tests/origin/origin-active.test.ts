import { describe, expect, it } from 'vitest';

import { originActiveResultSchema } from '../../src/origin/origin-active.js';

function accepts(value: unknown): boolean {
    return originActiveResultSchema.safeParse({ ok: true, value }).success;
}

describe('which origin main works in', () => {
    it('is an id or none, said and never left out', () => {
        expect(accepts({ id: 'local' })).toBe(true);
        expect(accepts({ id: null })).toBe(true);
        expect(accepts({})).toBe(false);
        expect(accepts({ id: '../x' })).toBe(false);
    });

    it('never carries the folder or the address of the origin', () => {
        expect(accepts({ id: 'team', root: 'C:/work' })).toBe(false);
        expect(accepts({ id: 'team', url: 'https://example.test' })).toBe(false);
    });
});
