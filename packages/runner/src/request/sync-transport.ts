import type {
    assertUsableTls,
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
    tlsOptionsOf,
    withCookieHeader,
} from '@mandor/transport-sync';

/**
 * The transport a send is handed. Only an app picks a transport, so runner names the functions of
 * the one of Request and never loads them: the app and the CLI pass them in.
 */
export type SyncTransport = {
    sendRequest: typeof sendRequest;
    withCookieHeader: typeof withCookieHeader;
    headersOnWire: typeof headersOnWire;
    sendReasonOf: typeof sendReasonOf;
    cutResponseOf: typeof cutResponseOf;
    /** What a gRPC call, which dials on its own, is refused its TLS settings with. */
    assertUsableTls: typeof assertUsableTls;
    tlsOptionsOf: typeof tlsOptionsOf;
};
