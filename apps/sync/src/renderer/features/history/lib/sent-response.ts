import type { HttpResponse, ResponseBody } from '@mandor/schema';

/** What the body view of a response measures and nothing that was sent has. */
const NOTHING_MEASURED = {
    sizes: { bodyBytes: 0, decoded: false, transferredBytes: 0 },
    timings: {
        connectMs: 0,
        dnsMs: 0,
        firstByteMs: 0,
        tlsMs: 0,
        totalMs: 0,
        viaProxy: false,
    },
};

/** What was sent, in the shape the body view of a response reads it in. */
export function sentResponseOf(headers: HttpResponse['headers'], body: ResponseBody): HttpResponse {
    return {
        ...NOTHING_MEASURED,
        body,
        cookies: [],
        headers,
        httpVersion: '1.1',
        redirects: [],
        status: 200,
        statusText: '',
    };
}

/** Whether a send carried nothing: no body, or a text with nothing in it. */
export function sentNothing(body: ResponseBody | null): body is null {
    return (
        body === null || (body.kind === 'inline' && body.encoding === 'utf8' && body.text === '')
    );
}
