import { describe, expect, it } from 'vitest';

import type { AsyncClient } from '../../src/client/async-client.js';
import { clientStatePush } from '../../src/manager/client-state-push.js';

function connectionOver(resumedAfter: string | undefined) {
    const client: AsyncClient = {
        state: 'open',
        open: () => undefined,
        send: () => undefined,
        close: () => undefined,
        dispose: () => undefined,
        resumedAfter,
    };

    return { client, request: { connectionId: 'c', transport: 'sse' as const, url: 'http://a' } };
}

describe('the push of a state of the client', () => {
    it('says where an open stream goes on from, and nowhere else', () => {
        const resumed = connectionOver('42');

        expect(clientStatePush(resumed, 'open')).toEqual({
            connectionId: 'c',
            state: 'open',
            resumedAfter: '42',
        });
        expect(clientStatePush(resumed, 'closed')).toEqual({ connectionId: 'c', state: 'closed' });
        expect(clientStatePush(connectionOver(undefined), 'open')).toEqual({
            connectionId: 'c',
            state: 'open',
        });
    });
});
