import type { WsClientState } from '../client/ws-client-state.js';
import type { ConnectionStatePush } from './connection-manager-events.js';
import type { LiveConnection } from './live-connection.js';

/** The state push a client's own move reports: an open stream also says where it goes on from. */
export function clientStatePush(
    { client, request }: Pick<LiveConnection, 'client' | 'request'>,
    state: WsClientState,
): ConnectionStatePush {
    const { connectionId } = request;
    const { resumedAfter } = client;

    return state === 'open' && resumedAfter !== undefined
        ? { connectionId, state, resumedAfter }
        : { connectionId, state };
}
