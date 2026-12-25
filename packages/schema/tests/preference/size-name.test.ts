import { describe, expect, it } from 'vitest';

import { KIB_BYTES, MIB_BYTES, sizeNameOf } from '../../src/preference/size-name.js';

describe('sizeNameOf', () => {
    it('names a size in the largest unit that keeps it whole', () => {
        expect(sizeNameOf(512 * KIB_BYTES)).toBe('512 KB');
        expect(sizeNameOf(64 * MIB_BYTES)).toBe('64 MB');
        expect(sizeNameOf(1024 * MIB_BYTES)).toBe('1 GB');
        expect(sizeNameOf(1536 * MIB_BYTES)).toBe('1536 MB');
    });
});
