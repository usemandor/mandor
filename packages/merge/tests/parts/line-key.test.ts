import { describe, expect, it } from 'vitest';

import { lineKey } from '../../src/parts/line-key.js';

describe('what makes two lines the same one', () => {
    it('tells a secret line from a plain one of the same text', () => {
        expect(lineKey({ text: 'a' })).not.toBe(lineKey({ text: 'a', secret: true }));
        expect(lineKey({ text: 'a' })).toBe(lineKey({ text: 'a' }));
    });
});
