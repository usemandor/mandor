import { describe, expect, it } from 'vitest';

import { sendsMatching } from '../../../../src/renderer/features/history/lib/history-filter.js';
import { ID_A, ID_B, ID_C, summaryOf } from '../../support/history-fixture.js';

const WORDS = { failed: 'Error', names: new Map([['orders/pay', 'Pay order']]) };

const SENDS = [
    summaryOf(ID_A, { url: 'https://api.example.com/orders' }),
    summaryOf(ID_B, {
        itemPath: 'orders/pay',
        method: 'POST',
        outcome: { bodyBytes: 9, graphqlErrors: 0, kind: 'response', status: 422, totalMs: 3 },
        url: 'https://test.example.com/orders',
    }),
    summaryOf(ID_C, {
        graphql: { operationName: 'Hero' },
        itemPath: null,
        outcome: { code: 'request-timeout', kind: 'failure' },
        url: 'https://test.example.com/graphql',
    }),
];

function kept(show: string, query = ''): string[] {
    return SENDS.filter(sendsMatching({ query, show }, WORDS)).map((send) => send.id);
}

describe('what a narrowing of the history keeps', () => {
    it('keeps every send, the failed ones, or those of one request', () => {
        expect(kept('*')).toEqual([ID_A, ID_B, ID_C]);
        expect(kept('!')).toEqual([ID_B, ID_C]);
        expect(kept('orders/pay')).toEqual([ID_B]);
    });

    it('searches the method, the host, the path, the status and the name of the request', () => {
        expect(kept('*', 'post')).toEqual([ID_B]);
        expect(kept('*', 'test.example')).toEqual([ID_B, ID_C]);
        expect(kept('*', '422')).toEqual([ID_B]);
        expect(kept('*', 'pay order')).toEqual([ID_B]);
        expect(kept('*', 'error')).toEqual([ID_C]);
        expect(kept('*', 'gql hero')).toEqual([ID_C]);
    });

    it('asks every word typed, within the choice', () => {
        expect(kept('*', 'orders 200')).toEqual([ID_A]);
        expect(kept('!', 'orders')).toEqual([ID_B]);
    });
});
