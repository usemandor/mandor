import { decoderOf } from '@mandor/event-stream/decoder';
import { PassThrough, type Readable, type Transform } from 'node:stream';

import type { Dispatcher } from 'undici';

import { headerLinesOf, startOfBody } from '../client/hear-refusal.js';
import { httpAnswerText } from '../client/http-answer-text.js';
import { readArrived } from './read-arrived.js';
import type { SseRefusal } from './sse-refusal.js';
import { SseRefusedError } from './sse-refused-error.js';

const STREAM_TYPE = 'text/event-stream';

/** What an answer is: a stream, with what undoes its coding, or the reason it is none. */
export type SseAnswered = { decoders: Transform[] } | { refusal: SseRefusedError };

/** The statuses that ask something of their own; any other refusal is just that. */
const REFUSAL_OF_STATUS: Partial<Record<number, SseRefusal>> = {
    200: 'not-stream',
    204: 'no-content',
    301: 'redirected',
    302: 'redirected',
    303: 'redirected',
    307: 'redirected',
    308: 'redirected',
    401: 'unauthorized',
};

/** The values of a header in a list of names and values, in the order they came. */
function headerOf(headers: readonly string[], name: string): string[] {
    return headers.filter(
        (_, index) => index % 2 === 1 && headers[index - 1]?.toLowerCase() === name,
    );
}

/** What undoes the codings an answer names, none for a plain one; nothing when one is unknown. */
function decodersOf(headers: readonly string[]): Transform[] | null {
    const codings = headerOf(headers, 'content-encoding')
        .flatMap((value) => value.split(','))
        .map((coding) => coding.trim())
        .filter((coding) => coding !== '' && coding.toLowerCase() !== 'identity');

    return codings.length === 0 ? [] : decoderOf(codings);
}

/** What the status and the type of an answer say that keeps it from being a stream, or nothing. */
function complaintOf(status: number, headers: readonly string[]): string | undefined {
    const [type] = headerOf(headers, 'content-type');
    const essence = type?.split(';', 1)[0]?.trim().toLowerCase();

    if (status !== 200) {
        return `${String(status)}, with content-type ${type ?? 'none'}`;
    }

    if (essence !== STREAM_TYPE) {
        return `200 with content-type ${type ?? 'none'}`;
    }

    return undefined;
}

/** A stream in a coding nothing undoes is the one refusal its status does not name. */
function reasonOf(status: number, decoders: Transform[] | null): SseRefusal | undefined {
    return status === 200 && decoders === null ? 'unreadable' : REFUSAL_OF_STATUS[status];
}

/** The start of what a refusal said; bytes nothing can decode are no words, and are left out. */
function saidBy(wire: Readable, decoders: Transform[] | null): Promise<string> {
    if (decoders === null) {
        return Promise.resolve('');
    }

    const body = new PassThrough();
    const said = startOfBody(body);

    readArrived(wire, decoders, {
        data: (chunk) => {
            body.write(chunk);
        },
        end: () => {
            body.end();
        },
    });

    return said;
}

/** What an answer is, with what the server said of one that opens no stream. */
export async function sseAnswerOf(response: Dispatcher.ResponseData): Promise<SseAnswered> {
    // Asked for raw, the headers are the names and values as they travelled.
    const raw = response.headers as unknown;
    const headers = raw as string[];
    const decoders = decodersOf(headers);
    const complaint = complaintOf(response.statusCode, headers);

    if (complaint === undefined && decoders !== null) {
        return { decoders };
    }

    const answer = httpAnswerText({
        status: response.statusCode,
        statusText: response.statusText,
        headers: headerLinesOf(headers),
        body: await saidBy(response.body, decoders),
    });

    // A stream by its status and type is turned down here only for its coding.
    const detail =
        complaint ??
        `200 with content-encoding ${headerOf(headers, 'content-encoding').join(', ')}`;

    return {
        refusal: new SseRefusedError(detail, answer, reasonOf(response.statusCode, decoders)),
    };
}
