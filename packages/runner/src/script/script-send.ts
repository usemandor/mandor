import { sizeNameOf, withSendDefaults } from '@mandor/schema';
import { SCRIPT_LIMITS } from '@mandor/script';
import { trimHeaderValue } from '@mandor/vars';
import { z } from 'zod';

import { textOfAnswer } from '../network/answer-content.js';
import type { NetworkFor } from '../network/network-for.js';
import { requestThrough, type ThroughAnswer } from '../network/request-through.js';
import type { ScriptSender } from './run-on-worker.js';
import { failedReply } from './send-reply.js';

/** What the guest sends: the request as plain text, which main reads again as untrusted. */
const sendPayloadSchema = z.object({
    url: z.string(),
    method: z.string().min(1),
    headers: z.array(z.object({ name: z.string().min(1), value: z.string() })),
    body: z.string().optional(),
});

type SendPayload = z.infer<typeof sendPayloadSchema>;

/** The schemes a script may reach: nothing local, nothing that is not a web request. */
const WEB_SCHEMES = new Set(['http:', 'https:']);

export type ScriptSenderDeps = {
    /** How each url reaches the network on this machine: proxy and certificates. */
    networkFor: NetworkFor;
    /**
     * Takes out of the text of an answer what must not reach the script. Main calls it for each
     * answer, on the body and on each value of a header, with what is secret at that moment.
     */
    hide: (text: string) => string;
    /** The most bytes the body of a request, or of its answer, may have. */
    maxBytes: number;
    /** How long one request may take. */
    timeoutMs?: number;
};

function payloadOf(text: string): SendPayload | undefined {
    try {
        const parsed = sendPayloadSchema.safeParse(JSON.parse(text));

        return parsed.success ? parsed.data : undefined;
    } catch {
        return undefined;
    }
}

/** The request read again, or why it cannot go out. */
function checked(
    text: string,
    maxBytes: number,
): { payload: SendPayload; url: URL } | { refusal: string } {
    const payload = payloadOf(text);

    if (payload === undefined) {
        return { refusal: 'The request is not valid' };
    }

    let url: URL;

    try {
        url = new URL(payload.url);
    } catch {
        return { refusal: 'The url of the request is not valid' };
    }

    if (!WEB_SCHEMES.has(url.protocol)) {
        return { refusal: `A script can send to http and https only, not to ${url.protocol}` };
    }

    if (Buffer.byteLength(payload.body ?? '') > maxBytes) {
        return { refusal: `The body of the request is bigger than ${sizeNameOf(maxBytes)}` };
    }

    return { payload, url };
}

function unescaped(part: string): string {
    try {
        return decodeURIComponent(part);
    } catch {
        return part;
    }
}

/**
 * The headers as a send lays them: trimmed, `user:password@` of the url as a Basic authorization
 * unless one was written, and the defaults of a send beside what the script wrote.
 */
function headersOf(url: URL, written: SendPayload['headers']): [string, string][] {
    const lines = written.map(({ name, value }): [string, string] => [
        name,
        trimHeaderValue(value),
    ]);
    const authorized = lines.some(([name]) => name.toLowerCase() === 'authorization');

    if ((url.username !== '' || url.password !== '') && !authorized) {
        const pair = `${unescaped(url.username)}:${unescaped(url.password)}`;

        lines.push(['authorization', `Basic ${Buffer.from(pair).toString('base64')}`]);
    }

    return withSendDefaults(lines);
}

/** The code of the network error when there is one; a request refused before going says why. */
function reasonOf(error: unknown): string {
    const { code } = error as { code?: unknown };

    if (typeof code === 'string' && code !== 'UND_ERR_INVALID_ARG') {
        return `The request failed: ${code}`;
    }

    return error instanceof Error ? error.message : String(error);
}

function okReply(answer: ThroughAnswer, startedAt: number, hide: (text: string) => string): string {
    const text = textOfAnswer(answer.body, answer.headers.get('content-type'));

    return JSON.stringify({
        ok: true,
        status: answer.status,
        headers: [...answer.headers].map(([name, value]) => ({ name, value: hide(value) })),
        text: hide(text),
        timeMs: Math.round(performance.now() - startedAt),
    });
}

/**
 * The sender of the scripts of an app: the one place a request of a script leaves from. The guest
 * only says what it wants; here the request is read again, held to the web schemes, to a size and
 * to a time, sent through the network of the machine and never followed to another address: a
 * redirect comes back to the script as it is. An answer carries what the script may read of it.
 */
export function newScriptSender({
    networkFor,
    hide,
    maxBytes,
    timeoutMs = SCRIPT_LIMITS.sendRequestMs,
}: ScriptSenderDeps): ScriptSender {
    const through = requestThrough(networkFor, maxBytes);

    return async (text, chain) => {
        const request = checked(text, maxBytes);

        if ('refusal' in request) {
            return failedReply(request.refusal);
        }

        const { payload, url } = request;
        const timeout = AbortSignal.timeout(timeoutMs);
        const startedAt = performance.now();

        try {
            const answer = await through(url, {
                method: payload.method.toUpperCase(),
                headers: headersOf(url, payload.headers),
                body: payload.body,
                signal: AbortSignal.any([chain, timeout]),
            });

            return okReply(answer, startedAt, hide);
        } catch (error) {
            return failedReply(
                timeout.aborted
                    ? `The request took longer than ${String(timeoutMs)} ms`
                    : reasonOf(error),
            );
        }
    };
}
