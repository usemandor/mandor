import type { ClientRequest, IncomingMessage } from 'node:http';
import type { Readable } from 'node:stream';

import { HandshakeRefusedError } from './handshake-refused-error.js';
import { ANSWER_BODY_BYTES, httpAnswerText } from './http-answer-text.js';

/** How long the body of a refusal is waited for: what came by then is what is told. */
const BODY_WAIT_MS = 2000;

/** A response a client read off the line, which always carries its status. */
type Answer = IncomingMessage & { statusCode: number };

/** The part of a `ws` socket that hands over an answer that is no upgrade. */
type Refusable = {
    on: (
        event: 'unexpected-response',
        listener: (request: ClientRequest, response: Answer) => void,
    ) => unknown;
};

/**
 * Makes a websocket say what the server answered in the place of the upgrade. With this
 * listener `ws` leaves the request open, and it is ended here with the error it would have
 * raised, the answer on it.
 */
export function hearRefusal(socket: Refusable): void {
    socket.on('unexpected-response', (request, response) => {
        // Once the answer has ended the request lets go of its line, and nothing else would cut one
        // the server keeps open.
        const line = response.socket;

        void startOfBody(response).then((body) => {
            const status = response.statusCode;
            const answer = httpAnswerText({
                status,
                statusText: response.statusMessage,
                headers: headerLinesOf(response.rawHeaders),
                body,
            });

            // Raised on the request, where `ws` hears its failures: destroying it with the error
            // says nothing once its answer has ended.
            request.emit('error', new HandshakeRefusedError(status, answer));
            request.destroy();
            line.destroy();
        });
    });
}

/** Each header as `name: value`, from the names and values as they came. */
export function headerLinesOf(raw: readonly string[]): string[] {
    return raw.flatMap((_, at) => (at % 2 === 0 ? [raw.slice(at, at + 2).join(': ')] : []));
}

/** The start of a body: all of it, or what fits, or what had come when the wait ran out. */
export function startOfBody(response: Readable): Promise<string> {
    const chunks: Buffer[] = [];
    let held = 0;

    return new Promise((resolve) => {
        const timer = setTimeout(done, BODY_WAIT_MS);

        function done(): void {
            clearTimeout(timer);
            response.removeAllListeners('data');
            resolve(Buffer.concat(chunks).toString());
        }

        response.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
            held += chunk.length;

            if (held > ANSWER_BODY_BYTES) {
                done();
            }
        });
        response.once('end', done);
        response.once('error', done);
        response.once('close', done);
    });
}
