import type { Readable } from 'node:stream';

import type { ConnectionPhases } from '../timing/connection-phases.js';
import type { TimedConnector } from '../timing/timed-connector.js';
import { readHead, type ReadHead } from './read-head.js';

/**
 * Stands between a socket and its reader until the head of the answer is through, then leaves:
 * the reader asks with `read`, and every byte after the head is the socket's own. A head past
 * `limit` goes through as it came, for the parser to refuse.
 */
function readThroughHead(socket: Readable, phases: ConnectionPhases, limit: number): void {
    const read = socket.read.bind(socket);
    let held: Buffer = Buffer.alloc(0);

    socket.read = (size?: number): Buffer | null => {
        for (;;) {
            // Asked until it has nothing: only then does the socket say when more arrives.
            const chunk = read(size) as Buffer | null;

            if (chunk === null) {
                return null;
            }

            held = held.length === 0 ? chunk : Buffer.concat([held, chunk]);

            const head: ReadHead | undefined =
                readHead(held) ?? (held.length > limit ? { through: held } : undefined);

            if (head !== undefined) {
                Reflect.deleteProperty(socket, 'read');
                phases.receivedHeaders = head.received;

                return head.through;
            }
        }
    };
}

/**
 * The connector of a direct dial, whose sockets have the head of their answer read before the
 * parser of undici sees it. An HTTP/2 socket is left as it is.
 */
export function headReadingConnector(
    connect: TimedConnector,
    phases: ConnectionPhases,
    limit: number,
): TimedConnector {
    return (options, callback) => {
        connect(options, (...answer) => {
            const [, socket] = answer;

            if (socket !== null && phases.alpnProtocol !== 'h2') {
                readThroughHead(socket, phases, limit);
            }

            callback(...answer);
        });
    };
}
