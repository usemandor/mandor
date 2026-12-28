/** The lines the transport, or whatever stands on the way, writes on an answer. */
const TRANSPORT_HEADERS: ReadonlySet<string> = new Set([
    'alt-svc',
    'connection',
    'content-encoding',
    'content-length',
    'date',
    'keep-alive',
    'proxy-connection',
    'server',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'via',
]);

/** Whether a header only tells how an answer travelled: nobody's promise to keep. */
export function isTransportHeader(name: string): boolean {
    return TRANSPORT_HEADERS.has(name.toLowerCase());
}
