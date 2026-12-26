import { describe, expect, it } from 'vitest';

import { sourceKey } from '../../src/plan/source-key.js';

describe('sourceKey', () => {
    it('is one for one kind and source, whatever else the origin says', () => {
        expect(sourceKey({ kind: 'har', sourceId: 'a', key: 'x' })).toBe(
            sourceKey({ kind: 'har', sourceId: 'a', fingerprint: 'y' }),
        );
    });

    it('tells apart the same source id of two kinds', () => {
        expect(sourceKey({ kind: 'har', sourceId: 'a' })).not.toBe(
            sourceKey({ kind: 'postman', sourceId: 'a' }),
        );
    });
});
