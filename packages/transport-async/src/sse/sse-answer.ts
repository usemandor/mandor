import type { Dispatcher } from 'undici';

import { headerLinesOf, startOfBody } from '../client/hear-refusal.js';
import { httpAnswerText } from '../client/http-answer-text.js';
import type { SseRefusal } from './sse-refusal.js';
import { SseRefusedError } from './sse-refused-error.js';

const STREAM_TYPE = 'text/event-stream';

/** What the head of an answer says that keeps it from being a stream, or nothing. */
function complaintOf(status: number, headers: readonly string[]): string | undefined {
    const type = headerOf(headers, 'content-type');
    const coding = headerOf(headers, 'content-encoding') ?? 'identity';
    const essence = type?.split(';', 1)[0]?.trim().toLowerCase();

    if (status !== 200) {
        return `${String(status)}, with content-type ${type ?? 'none'}`;
    }

    if (essence !== STREAM_TYPE) {
        return `200 with content-type ${type ?? 'none'}`;
    }

    // A coding that was undone is no longer named: one left over cannot be read.
    if (coding.toLowerCase() !== 'identity') {
        return `200 with content-encoding ${coding}`;
    }

    return undefined;
}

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

/** The value of a header in a list of names and values, in the order they came. */
function headerOf(headers: readonly string[], name: string): string | undefined {
    const at = headers.findIndex((each, index) => index % 2 === 0 && each.toLowerCase() === name);

    return at === -1 ? undefined : headers[at + 1];
}

/** Why an answer opens no stream, with what the server said, or nothing when it does open one. */
export async function sseRefusalOf(
    response: Dispatcher.ResponseData,
): Promise<SseRefusedError | undefined> {
    // Asked for raw, the headers are the names and values as they travelled.
    const raw = response.headers as unknown;
    const headers = raw as string[];
    const detail = complaintOf(response.statusCode, headers);

    if (detail === undefined) {
        return undefined;
    }

    const answer = httpAnswerText({
        status: response.statusCode,
        statusText: response.statusText,
        headers: headerLinesOf(headers),
        body: await startOfBody(response.body),
    });

    return new SseRefusedError(detail, answer, REFUSAL_OF_STATUS[response.statusCode]);
}
