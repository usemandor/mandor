import { CHANNELS, type Channel } from '@mandor/ipc';
import type { HandlerIpc } from '@mandor/host';

import type { SchemaDeps } from './introspect-over-socket.js';
import {
    startOperationOverSocket,
    stopOperationOverSocket,
    type OperationDeps,
} from './operation-sockets.js';

const CHANNEL_LIST: Channel[] = [
    CHANNELS.wsOperationStart,
    CHANNELS.wsOperationStop,
    CHANNELS.wsGraphqlSchemaRead,
    CHANNELS.wsGraphqlIntrospect,
];

/**
 * The four channels of a GraphQL connection beyond the ones every socket has: start and stop an
 * operation on its open socket, and read or ask for the schema of the server it dials. They take
 * what the socket handlers already hold: the port and what each socket opened with.
 *
 * The code of the schema carries `graphql`, which weighs on the memory and the start of the app:
 * it loads the first time a GraphQL connection asks, and main carries none of it until then.
 */
export function registerWsGraphqlHandlers(
    ipc: HandlerIpc,
    deps: OperationDeps & SchemaDeps,
): () => void {
    ipc.handle(CHANNELS.wsOperationStart, (_event, raw) => startOperationOverSocket(deps, raw));
    ipc.handle(CHANNELS.wsOperationStop, (_event, raw) => stopOperationOverSocket(deps, raw));
    ipc.handle(CHANNELS.wsGraphqlSchemaRead, async (_event, raw) => {
        const { readSocketSchema } = await import('./introspect-over-socket.js');

        return readSocketSchema(deps, raw);
    });
    ipc.handle(CHANNELS.wsGraphqlIntrospect, async (_event, raw) => {
        const { introspectOverSocket } = await import('./introspect-over-socket.js');

        return introspectOverSocket(deps, raw);
    });

    return () => {
        CHANNEL_LIST.forEach((channel) => {
            ipc.removeHandler(channel);
        });
    };
}
