import type { IncomingHttpHeaders } from 'node:http';

import { unpacked } from './answer-content.js';
import { boundedBody } from './bounded-body.js';
import type { NetworkFor } from './network-for.js';

export type ThroughRequest = {
    method: string;
    headers: readonly (readonly [string, string])[];
    body: string | undefined;
    signal: AbortSignal;
};

export type ThroughAnswer = { status: number; headers: Headers; body: Uint8Array };

function headersOf(raw: IncomingHttpHeaders): Headers {
    const headers = new Headers();

    for (const [name, value] of Object.entries(raw)) {
        // A header that came has a value: the type allows none only for a name never sent.
        for (const line of [value].flat()) {
            headers.append(name, String(line));
        }
    }

    return headers;
}

/**
 * One request by the same road as `fetchThrough`, with a limit of its own and without what `fetch` refuses of its own: a
 * GET with a body, any method, any status. It follows no redirect. The url names the address
 * only; a user or a password written in it is for the headers of whoever asks.
 */
export function requestThrough(
    networkFor: NetworkFor,
    maxBytes: number,
): (url: URL, request: ThroughRequest) => Promise<ThroughAnswer> {
    return async (url, { method, headers, body, signal }) => {
        const path = `${url.pathname}${url.search}`;
        // It carries `undici`, which loads with the first request: see `fetchThrough`. A cancel
        // that arrives meanwhile is found by the check below, before anything is dialed.
        const { dispatcherFor } = await import('./dispatcher-for.js');
        const dispatcher = dispatcherFor(await networkFor(`${url.origin}${path}`));

        // Until the socket is up only the dispatcher can end a request: it is torn down with it.
        function cut(): void {
            void dispatcher.destroy(signal.reason as Error);
        }

        signal.addEventListener('abort', cut, { once: true });

        try {
            signal.throwIfAborted();

            const answer = await dispatcher.request({
                origin: url.origin,
                path,
                method,
                headers: headers.flat(),
                body: body ?? null,
                signal,
            });
            const wire = await boundedBody(answer.body, maxBytes);
            const answered = headersOf(answer.headers);

            return {
                status: answer.statusCode,
                headers: answered,
                body: await unpacked(wire, answered.get('content-encoding'), maxBytes),
            };
        } finally {
            signal.removeEventListener('abort', cut);
            await dispatcher.destroy();
        }
    };
}
