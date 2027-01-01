import { WsClientError } from '../client/ws-client-error.js';
import { StompCommandError } from '../stomp/stomp-command-error.js';
import type { StompOperations } from '../stomp/stomp-operations.js';
import type { LiveConnection } from './live-connection.js';

/** What only a STOMP connection can be asked, while it is open. */
export function stompOf({
    client,
}: {
    client: Pick<LiveConnection['client'], 'state' | 'stomp'>;
}): StompOperations {
    if (client.stomp === undefined) {
        throw new StompCommandError('unsupported', 'this connection has no such operation');
    }

    if (client.state !== 'open') {
        throw new WsClientError('send', client.state);
    }

    return client.stomp;
}
