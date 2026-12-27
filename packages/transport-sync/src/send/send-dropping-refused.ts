import type { SyncRequest } from '../request/sync-request.js';
import { headersOnWire } from '../request/wire-headers.js';

/**
 * Whether Node's HTTP/2 refused a line of the request, before writing a byte of it. undici hands
 * on an error of its own, with Node's as the cause.
 */
function refusedByHttp2(error: unknown): boolean {
    const cause = error instanceof Error ? error.cause : undefined;

    return (
        cause instanceof Error &&
        'code' in cause &&
        cause.code === 'ERR_HTTP2_INVALID_CONNECTION_HEADERS'
    );
}

/**
 * Sends one hop as it was written, and again without the lines HTTP/2 has no place for when the
 * server picked it. Only the handshake says which protocol a hop speaks, and the lines are good
 * over HTTP/1.1, so they are not left out beforehand.
 */
export async function sendDroppingRefused<Sent>(
    hop: SyncRequest,
    send: (request: SyncRequest) => Promise<Sent>,
): Promise<Sent> {
    try {
        return await send(hop);
    } catch (error) {
        if (!refusedByHttp2(error)) {
            throw error;
        }

        return send({ ...hop, headers: headersOnWire(hop.headers, hop.body, '2') });
    }
}
