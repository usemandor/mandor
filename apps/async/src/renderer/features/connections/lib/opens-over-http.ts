import type { Connection, ConnectionTransport } from '@mandor/schema';
import { addressToKeep } from '@mandor/vars';

/** The line each one is reached on without an HTTP request first: a gRPC channel, always. */
const OWN_LINE: Partial<Record<ConnectionTransport, RegExp>> = {
    grpc: /(?:)/u,
    mqtt: /^mqtts?:/iu,
    stomp: /^stomps?:/iu,
};

/**
 * Whether a connection opens, or may open, with an HTTP request, which is what carries headers
 * and a query. A broker on its own line sends none; an address whose scheme comes from a variable,
 * or that is not written yet, may still turn out to be a WebSocket.
 */
export function opensOverHttp({ transport, url }: Pick<Connection, 'transport' | 'url'>): boolean {
    return OWN_LINE[transport]?.test(addressToKeep(url, transport)) !== true;
}
