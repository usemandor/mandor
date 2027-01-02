import type { CallEnd } from '@mandor/grpc';
import type { SyncBody, SyncResponse } from '@mandor/transport-sync';

/** The largest status an answer names; past it the server said something gRPC has no name for. */
const LARGEST_STATUS = 99;
const UNKNOWN_STATUS = 2;

export type GrpcAnswer = {
    end: CallEnd;
    metadata: readonly (readonly [string, string])[];
    body: SyncBody;
    bodyBytes: number;
    transferredBytes: number;
    requestHeaders: readonly (readonly [string, string])[];
    requestBodyBytes: number;
    firstByteMs: number;
    totalMs: number;
    viaProxy: boolean;
};

function headBytes(headers: readonly (readonly [string, string])[]): number {
    return headers.reduce(
        (total, [name, value]) => total + Buffer.byteLength(`${name}: ${value}\r\n`),
        0,
    );
}

/** The status the server sent, as the headers of its answer; nothing when it sent none. */
function statusHeaders({ source, code, message }: CallEnd): [string, string][] {
    if (source !== 'server') {
        return [];
    }

    const said: [string, string][] = [['grpc-status', String(code)]];

    return message === '' ? said : [...said, ['grpc-message', message]];
}

/** A call as a response: the status is the gRPC code, and the trailers join the headers. */
export function grpcResponseOf(answer: GrpcAnswer): SyncResponse {
    const { end, metadata, body, bodyBytes, transferredBytes, firstByteMs, totalMs } = answer;
    const trailers = end.trailers.map(({ key, value }): [string, string] => [key, value]);
    const headers = [...metadata, ...trailers, ...statusHeaders(end)];

    return {
        status: end.code > LARGEST_STATUS ? UNKNOWN_STATUS : end.code,
        statusText: end.name,
        httpVersion: '2',
        headers,
        body,
        sizes: {
            transferredBytes,
            bodyBytes,
            decoded: true,
            headerBytes: headBytes(headers),
            requestHeaderBytes: headBytes(answer.requestHeaders),
            requestBodyBytes: answer.requestBodyBytes,
        },
        timings: {
            dnsMs: 0,
            connectMs: 0,
            tlsMs: 0,
            firstByteMs,
            totalMs,
            viaProxy: answer.viaProxy,
        },
        redirects: [],
    };
}
