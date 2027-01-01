import type { ImportResource } from '../resource/import-resource.js';
import { definedOnly } from './resource-parts.js';
import { type ConnectionSource, socketConnectionResource } from './socket-connection-resource.js';
import type { ForeignWebsocket } from './websocket-connection.js';

/** A request that listens for events: what a WebSocket one has, and no handshake of its own. */
export type ForeignEventStream = ForeignWebsocket;

/** The connection such a request becomes: its address, headers, query, notes and auth. */
export function eventStreamConnectionOf(
    source: ForeignEventStream,
    where: ConnectionSource,
): ImportResource {
    const fields = {
        name: source.name,
        url: source.url,
        transport: 'sse' as const,
        headers: source.headers.filter((line) => line.key !== ''),
        ...definedOnly({
            params: source.query.length === 0 ? undefined : [...source.query],
            description: source.description === '' ? undefined : source.description,
            auth: source.auth,
        }),
    };

    return socketConnectionResource(fields, where, {
        degradations: source.degradations,
        undialable: 'urlNotEventStream',
    });
}
