import type { ErrorCode } from '@mandor/ipc';
import {
    createRequestItem,
    type GraphqlBlock,
    type HttpResponse,
    parseGraphqlRequestItem,
    type ResponseBody,
    type SendableItem,
} from '@mandor/schema';

import type { RecordedSend } from '../../../../src/main/history/history-entry-of.js';

const ZERO = '00000000-0000-4000-8000-';

/** A well-formed uuid for the n-th send, so a test can name sends by number. */
export function idOf(n: number): string {
    return `${ZERO}${String(n).padStart(12, '0')}`;
}

export function responseOf(
    body: ResponseBody | null,
    headers: [string, string][] = [],
): HttpResponse {
    return {
        status: 200,
        statusText: 'OK',
        httpVersion: '1.1',
        headers,
        body,
        sizes: { transferredBytes: 1, bodyBytes: 1, decoded: true },
        timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 1, totalMs: 2, viaProxy: false },
        redirects: [],
        cookies: [],
    };
}

type Options = {
    sentAt?: Date;
    bytes?: RecordedSend['sent']['bytes'];
    headers?: [string, string][];
    response?: HttpResponse;
};

/** A send of the workspace `pagos` that ended with a response, as the recorder is told of it. */
export function sendOf(root: string, n: number, options: Options = {}): RecordedSend {
    return {
        root,
        input: {
            sendId: idOf(n),
            workspaceId: 'pagos',
            itemPath: 'pedidos/crear',
            environmentId: null,
            request: { kind: 'request', ...createRequestItem({ name: 'Crear' }) },
        },
        startedAt: options.sentAt ?? new Date(Date.UTC(2026, 8, 1, 0, 0, n)),
        sent: {
            method: 'POST',
            url: 'http://localhost/pedidos',
            headers: options.headers ?? [],
            bytes: options.bytes,
        },
        outcome: { ok: true, value: options.response ?? responseOf(null) },
    };
}

/** A body that is read while it goes: the pieces of its files, and what was typed beside them. */
export function streamedOf(pieces: () => AsyncIterable<Uint8Array>, byteLength: number) {
    return { byteLength, chunks: pieces, outline: new TextEncoder().encode('typed') };
}

/** The same send, but it ended without a response. */
export function failedSendOf(root: string, n: number, code: ErrorCode): RecordedSend {
    return {
        ...sendOf(root, n),
        outcome: { ok: false, error: { code, message: 'it failed' } },
    };
}

/** A GraphQL request as the collection sends it, with the operation given. */
export function graphqlItemOf(graphql: GraphqlBlock): SendableItem {
    const item = parseGraphqlRequestItem({
        kind: 'graphql',
        name: 'Hero',
        tags: [],
        body: { graphql },
    });

    return { kind: 'graphql', ...item };
}

/** The send of a GraphQL request of the workspace `pagos`, whose operation is the one given. */
export function graphqlSendOf(root: string, n: number, graphql: GraphqlBlock): RecordedSend {
    const send = sendOf(root, n);

    return { ...send, input: { ...send.input, request: graphqlItemOf(graphql) } };
}

/** A send that failed once the head had arrived: the error, and what came of the response. */
export function cutSendOf(
    root: string,
    n: number,
    code: ErrorCode,
    response: HttpResponse = responseOf({ kind: 'inline', encoding: 'utf8', text: 'half' }),
): RecordedSend {
    return {
        ...sendOf(root, n),
        outcome: {
            ok: false,
            error: { code, message: 'it failed' },
            response: { ...response, incomplete: true },
        },
    };
}
