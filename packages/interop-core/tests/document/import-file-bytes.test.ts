import { describe, expect, it } from 'vitest';

import { IMPORT_FILE_BYTES } from '../../src/document/import-file-bytes.js';

describe('the largest file an import reads', () => {
    it('is 256 MiB', () => {
        expect(IMPORT_FILE_BYTES).toBe(268_435_456);
    });
});
