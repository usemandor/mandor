import type { ClientRequest, IncomingMessage } from 'node:http';

import { headerLinesOf, startOfBody } from './hear-refusal.js';
import { httpAnswerText } from './http-answer-text.js';
import { RedirectedError } from './redirected-error.js';

/** The statuses that send a request somewhere else. */
const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

type Heard = (response: IncomingMessage) => void;

/**
 * Keeps whoever wrote a request from following a redirect: the request fails in the place of the
 * answer. The XHR under the Socket.IO engine follows one with every header, credentials
 * included, to whatever host it names, and a loop of them never ends. Call it before the request
 * goes out: who wrote it is already listening for its answer.
 */
export function stopRedirect(
    request: ClientRequest,
    redirected: (refusal: RedirectedError) => void,
): void {
    const follow = request.listeners('response') as Heard[];

    request.removeAllListeners('response');
    request.once('response', (response: IncomingMessage) => {
        const status = Number(response.statusCode);

        if (!REDIRECTS.has(status)) {
            for (const heard of follow) {
                heard.call(request, response);
            }

            return;
        }

        void startOfBody(response).then((body) => {
            const refusal = new RedirectedError(
                status,
                httpAnswerText({
                    status,
                    statusText: response.statusMessage,
                    headers: headerLinesOf(response.rawHeaders),
                    body,
                }),
            );

            redirected(refusal);
            request.emit('error', refusal);
            request.destroy();
        });
    });
}
