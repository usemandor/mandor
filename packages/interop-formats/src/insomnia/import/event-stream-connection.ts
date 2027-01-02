import { distinct, eventStreamConnectionOf, type ImportResource } from '@mandor/interop-core';

import { EVENT_STREAM_HEADER } from '../document/is-event-stream.js';
import type { InsomniaRequest } from '../document/insomnia-tree.js';
import { authOf } from './auth-of.js';
import { dialedUrlOf } from './dialed-url-of.js';
import { linesOf, queryLinesOf } from './request-resource.js';
import { withTemplates } from './template-of.js';

/** Insomnia dials an address with no scheme as plain http, and a connection has to say it. */
function withScheme(url: string): string {
    return url === '' || url.includes('://') || url.startsWith('{{') ? url : `http://${url}`;
}

/**
 * One event stream of the collection as a connection of the workspace. The header that made it
 * one does not come along: the transport asks for the stream by itself.
 */
export function eventStreamResourceOf(
    request: InsomniaRequest,
    sourceId: string,
    route: string,
): ImportResource {
    const auth = authOf(request.authentication, 'request');
    const headers = request.headers.filter((row) => row.name !== EVENT_STREAM_HEADER.name);
    const mapped = withTemplates({
        url: dialedUrlOf(request),
        headers: linesOf(headers),
        query: queryLinesOf(request.parameters),
        description: request.description,
        auth: auth.auth,
    });

    return eventStreamConnectionOf(
        {
            ...mapped.value,
            url: withScheme(mapped.value.url),
            name: request.name,
            degradations: distinct([...auth.degradations, ...mapped.notes]),
        },
        { kind: 'insomnia', sourceId, route },
    );
}
