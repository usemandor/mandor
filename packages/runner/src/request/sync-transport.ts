import type {
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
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
};
