import { distinct, websocketConnectionOf, type ImportResource } from '@mandor/interop-core';

import type { InsomniaWebSocket } from '../document/insomnia-tree.js';
import { authOf } from './auth-of.js';
import { dialedUrlOf } from './dialed-url-of.js';
import { linesOf, queryLinesOf } from './request-resource.js';
import { withTemplates } from './template-of.js';

/**
 * One WebSocket request of the collection as a connection of the workspace: the address with its
 * path parameters filled in, the headers and the query in their rows, the notes and its own auth.
 * Insomnia keeps no saved messages for it, so none enter. `route` is the id the connection takes,
 * and the name is the one it is called by.
 */
export function websocketResourceOf(
    socket: InsomniaWebSocket,
    sourceId: string,
    route: string,
): ImportResource {
    const auth = authOf(socket.authentication, 'request');
    const mapped = withTemplates({
        url: dialedUrlOf(socket),
        headers: linesOf(socket.headers),
        query: queryLinesOf(socket.parameters),
        description: socket.description,
        auth: auth.auth,
    });

    return websocketConnectionOf(
        {
            ...mapped.value,
            name: socket.name,
            degradations: distinct([...auth.degradations, ...mapped.notes]),
        },
        { kind: 'insomnia', sourceId, route },
    );
}
