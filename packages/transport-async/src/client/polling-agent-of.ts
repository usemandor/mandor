import type { Agent as HttpAgent, IncomingMessage } from 'node:http';

import { baseAgentOf, preparedAgentOf } from './prepared-agent-of.js';
import type { RedirectedError } from './redirected-error.js';
import { stopRedirect } from './stop-redirect.js';

/**
 * The most one poll may answer while the connection allows no larger message. The library
 * underneath keeps the whole answer and copies it on every piece that arrives, so main pays for
 * it twice: in memory, and in time that grows with the square of its size. A real server answers
 * a poll with a few packets.
 */
export const MAX_POLL_RESPONSE_BYTES = 16 * 1024 * 1024;

/**
 * The agent every poll goes out by: the one given (a proxy), or a fresh one per socket, as when
 * none is given. An answer that passes the larger of `MAX_POLL_RESPONSE_BYTES` and the largest
 * message the connection allows is cut, and the poll fails as a dropped connection does. No
 * redirect is followed: the poll fails, and `redirected` hears why. A websocket keeps its own
 * limit, follows nothing, and never goes through here.
 */
export function pollingAgentOf(
    secure: boolean,
    agent: HttpAgent | undefined,
    maximumMessageBytes: number | undefined,
    redirected: (refusal: RedirectedError) => void,
): HttpAgent {
    const limit = Math.max(MAX_POLL_RESPONSE_BYTES, maximumMessageBytes ?? 0);

    return preparedAgentOf(baseAgentOf(secure, agent), (request) => {
        stopRedirect(request, redirected);
        request.once('response', (response: IncomingMessage) => {
            limitAnswer(response, limit);
        });
    });
}

function limitAnswer(response: IncomingMessage, limit: number): void {
    let received = 0;

    response.on('data', (chunk: Buffer) => {
        received += chunk.length;

        if (received > limit) {
            response.destroy(new Error(`a poll answered past ${String(limit)} bytes`));
        }
    });
}
