import { describe, expect, it, vi } from 'vitest';

import type { WsClientState } from '../../src/client/ws-client-state.js';
import { checkConnection } from '../../src/manager/check-connection.js';

function connection(state: WsClientState, renewing?: AbortController) {
    const check = vi.fn();
    const held = { client: { state, check }, reconnectTimer: undefined, renewing };

    return { check, held };
}

describe('checkConnection', () => {
    it('asks the open one whether it is still there', () => {
        const { check, held } = connection('open');

        const dial = vi.fn();

        checkConnection(held, dial);

        expect(check).toHaveBeenCalledOnce();
        expect(dial).not.toHaveBeenCalled();
    });

    it('leaves one on its way, and one renewing its request, as they are', () => {
        const renewing = new AbortController();
        const dialing = connection('connecting');
        const renewal = connection('closed', renewing);

        const dial = vi.fn();

        checkConnection(dialing.held, dial);
        checkConnection(renewal.held, dial);

        expect(dial).not.toHaveBeenCalled();
        expect(dialing.check).not.toHaveBeenCalled();
        expect(renewal.check).not.toHaveBeenCalled();
        expect(renewing.signal.aborted).toBe(false);
    });
});
