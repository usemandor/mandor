import { describe, expect, it } from 'vitest';

import { varsOf } from '../../src/request/send-chain.js';

describe('varsOf', () => {
    it('keeps the values the scripts set, the last of a name, and nothing else they asked', () => {
        expect(
            varsOf([
                { kind: 'var', name: 'page', value: '1' },
                { kind: 'header', name: 'X-A', op: 'set', value: 'a' },
                { kind: 'var', name: 'page', value: '2' },
                { kind: 'var', name: 'token', value: 't' },
            ]),
        ).toEqual({ page: '2', token: 't' });
    });
});
