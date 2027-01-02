import {
    concreteAuthOf,
    describedRowsOf,
    listedRows,
    type FormatDocument,
} from '@mandor/interop-core';
import type { ConcreteAuth, Connection } from '@mandor/schema';

import { EVENT_STREAM_HEADER } from '../document/is-event-stream.js';
import { authDocumentOf } from './auth-document.js';
import { insomniaIdOf } from './insomnia-id.js';
import { queryRowsOf } from './query-rows.js';
import { withInsomniaVariables } from './reference-of.js';

/**
 * One Server-Sent Events connection as Insomnia keeps an event stream: a GET request that asks
 * for one in its Accept header, which is all that tells it from any other. An Accept row of the
 * connection's own gives way to it. `inherited` is the auth of the workspace.
 */
export function eventStreamDocumentOf(
    connection: Connection,
    inherited: ConcreteAuth | undefined,
): FormatDocument {
    const auth = concreteAuthOf(connection.auth) ?? inherited;
    const own = connection.headers.filter(
        (line) => line.key.toLowerCase() !== EVENT_STREAM_HEADER.name.toLowerCase(),
    );
    const content: FormatDocument = {
        url: connection.url,
        name: connection.name,
        meta: {
            id: insomniaIdOf('req', connection.id),
            ...(connection.description === undefined
                ? {}
                : { description: connection.description }),
        },
        method: 'GET',
        headers: [{ ...EVENT_STREAM_HEADER }, ...describedRowsOf(own)],
        ...listedRows('parameters', queryRowsOf(connection.params ?? [])),
        ...(auth === undefined ? {} : { authentication: authDocumentOf(auth) }),
    };

    return withInsomniaVariables(content);
}
