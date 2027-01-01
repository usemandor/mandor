import { describe, expect, it, vi } from 'vitest';

import type { WsClientState } from '../../src/client/ws-client-state.js';
import { reactionsOf, UNAWAITED_FRAME } from '../../src/stomp/stomp-reactions.js';

const handlers = { greeted: vi.fn(), refused: vi.fn(), answered: vi.fn(), arrived: vi.fn() };
const reactions = reactionsOf(handlers);

describe('what each frame of a STOMP server does (reactionsOf)', () => {
    it.each<WsClientState>(['idle', 'error', 'closed', 'reconnecting'])(
        'does nothing with a frame of a connection that is %s',
        (state) => {
            expect(reactions[state]).toBeUndefined();
        },
    );

    it('takes a CONNECTED only while connecting, and nothing delivered before it', () => {
        expect(reactions.connecting).toEqual({
            CONNECTED: handlers.greeted,
            ERROR: handlers.refused,
        });
        expect(reactions.open).not.toHaveProperty('CONNECTED');
    });

    /** What was delivered before the server took the goodbye did arrive, late as it reads. */
    it('goes on hearing after the goodbye, where an unknown frame is no longer a fault', () => {
        expect(reactions.closing).toEqual({
            ERROR: handlers.refused,
            RECEIPT: handlers.answered,
            MESSAGE: handlers.arrived,
        });
        expect(UNAWAITED_FRAME).toEqual({ connecting: 'foreign', open: 'protocol' });
    });
});
