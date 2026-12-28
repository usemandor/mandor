import type { SyncResponse } from '../response/sync-response.js';

type Header = readonly [string, string];

type Protocol = SyncResponse['httpVersion'];

/**
 * Lines that describe the connection and the client refuses as written: it writes its own. They
 * come along when a request is pasted from another tool. `Connection` is the client's to read.
 */
const OF_THE_CONNECTION: ReadonlySet<string> = new Set([
    'expect',
    'keep-alive',
    'transfer-encoding',
    'upgrade',
]);

/** What each protocol leaves out. HTTP/2 has no other `te` than `trailers`, nor these two lines. */
const LEFT_OUT: Record<Protocol, (name: string, value: string) => boolean> = {
    '1.1': (name) => OF_THE_CONNECTION.has(name),
    '2': (name, value) =>
        OF_THE_CONNECTION.has(name) ||
        name === 'proxy-connection' ||
        name === 'http2-settings' ||
        (name === 'te' && value !== 'trailers'),
};

/**
 * The lines of a request as they leave over a protocol. A `Content-Length` written by hand says
 * what the body is, not what was typed, and a request without a body carries none.
 */
export function headersOnWire(
    headers: readonly Header[],
    body: { byteLength: number } | undefined,
    protocol: Protocol = '1.1',
): Header[] {
    const bytes = body?.byteLength ?? 0;
    const length = headers.findIndex(([name]) => name.toLowerCase() === 'content-length');

    return headers.flatMap((header, index): Header[] => {
        const [name, value] = header;
        const lowered = name.toLowerCase();

        if (lowered === 'content-length') {
            return index === length && bytes > 0 ? [[name, String(bytes)]] : [];
        }

        return LEFT_OUT[protocol](lowered, value) ? [] : [header];
    });
}
