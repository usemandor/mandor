import { describe, expect, it } from 'vitest';

import { BODY } from '../../../src/mcp/body-schema.js';

describe('a body sent with a key its type does not take', () => {
    it('names the keys that type does take', () => {
        const refused = BODY.safeParse({ type: 'urlencoded', urlencoded: [] });

        expect(refused.error?.message).toContain('Unknown field \\"urlencoded\\"');
        expect(refused.error?.message).toContain('It takes: type, fields.');
    });
});
