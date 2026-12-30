import { describe, expect, it } from 'vitest';

import { blobIdOf } from '../../src/repo/blob-id.js';

const SHA1_EMPTY = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';
const SHA256_EMPTY = '473a0f4c3be8a93681a267e3b1e9a7dcda1185436fe141f7749120a303721813';

describe('the id git gives a file', () => {
    it('is told by the kind of ids of the repo, as long as the one given', () => {
        expect(blobIdOf('', SHA1_EMPTY)).toBe(SHA1_EMPTY);
        expect(blobIdOf('', SHA256_EMPTY)).toBe(SHA256_EMPTY);
    });
});
