import {
    createRequestItem,
    type HttpResponse,
    type RequestExample,
    type SendableItem,
} from '@mandor/schema';

/** A schema that asks for a hero: a number and a name. */
const HERO = JSON.stringify({
    type: 'object',
    required: ['id', 'name'],
    properties: { id: { type: 'integer' }, name: { type: 'string' } },
});

export function example(fields: Partial<RequestExample> = {}): RequestExample {
    return {
        name: 'OK',
        status: '200',
        contentType: 'application/json',
        body: '',
        schema: HERO,
        ...fields,
    };
}

export function item(examples: RequestExample[], method = 'GET'): SendableItem {
    return { ...createRequestItem({ name: 'Hero' }), kind: 'request', method, examples };
}

/** The answer of a send with `text` as its body; null is an answer with no body. */
export function answered(text: string | null, fields: Partial<HttpResponse> = {}): HttpResponse {
    return {
        status: 200,
        statusText: 'OK',
        httpVersion: '1.1',
        headers: [['content-type', 'application/json']],
        body: text === null ? null : { kind: 'inline', encoding: 'utf8', text },
        sizes: { transferredBytes: 0, bodyBytes: text?.length ?? 0, decoded: false },
        timings: {
            dnsMs: 0,
            connectMs: 0,
            tlsMs: 0,
            firstByteMs: 0,
            totalMs: 0,
            viaProxy: false,
        },
        redirects: [],
        cookies: [],
        ...fields,
    };
}
