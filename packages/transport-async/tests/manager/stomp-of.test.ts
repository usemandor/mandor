import { describe, expect, it } from 'vitest';

import type { WsClientState } from '../../src/client/ws-client-state.js';
import { stompOf } from '../../src/manager/stomp-of.js';
import type { StompOperations } from '../../src/stomp/stomp-operations.js';

const stomp: StompOperations = {
    acknowledge: () => Promise.resolve({ confirmed: true }),
    transaction: () => Promise.resolve({ confirmed: true }),
};

describe('what only a STOMP connection can be asked (stompOf)', () => {
    it('hands over the operations of an open one', () => {
        expect(stompOf({ client: { state: 'open', stomp } })).toBe(stomp);
    });

    it.each<WsClientState>(['idle', 'connecting', 'closing', 'closed', 'error', 'reconnecting'])(
        'refuses one that is %s, saying how it is',
        (state) => {
            expect(() => stompOf({ client: { state, stomp } })).toThrow(
                expect.objectContaining({ name: 'WsClientError', state }) as Error,
            );
        },
    );

    /** Waiting for it to open would not give another protocol these operations. */
    it('says another protocol never has them, open or not', () => {
        for (const state of ['open', 'closed'] as const) {
            expect(() => stompOf({ client: { state, stomp: undefined } })).toThrow(
                expect.objectContaining({ reason: 'unsupported' }) as Error,
            );
        }
    });
});
