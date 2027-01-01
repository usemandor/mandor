import type { ClientOptions } from 'ws';

import {
    DEFAULT_HANDSHAKE_TIMEOUT_MS,
    tlsOptionsOf,
    type ClientProxy,
    type ClientTls,
} from './client-network.js';
import type { KeepaliveSettings } from './keepalive-watchdog.js';
import { loopbackLookup } from './loopback-lookup.js';
import { MAX_HEADER_BYTES } from './prepared-agent-of.js';
import { proxyAgentOf } from './proxy-agent-of.js';

export type WsClientOptions = {
    headers?: Record<string, string> | undefined;
    subprotocols?: string[] | undefined;
    /** Largest inbound frame accepted, in bytes; a bigger one closes the connection. */
    maximumPayloadBytes?: number | undefined;
    /** Whether wss validates the server certificate. Absent means it does. */
    verifyCertificate?: boolean | undefined;
    /** The beat the socket proves its liveness by. Absent means the line stays silent. */
    keepalive?: KeepaliveSettings | undefined;
    /** How long the opening handshake may take. Absent is the default of the package. */
    handshakeTimeoutMs?: number | undefined;
    /** An authority and a client certificate beyond the system store. */
    tls?: ClientTls | undefined;
    /** The proxy the socket tunnels through. Absent goes direct. */
    proxy?: ClientProxy | undefined;
    /**
     * Every frame arrives as the bytes it carried, a text one unchecked: for a protocol that
     * reads bytes, whose servers may send them as text whatever they are.
     */
    bytesOnly?: boolean | undefined;
};

/**
 * How long the other side has to finish a closing handshake before the line is cut, whoever
 * asked to close: a server on a dead link answers no closing frame, and one that sent it may
 * never hang up. `ws` waits half a minute, with the window showing the line as it was.
 */
export const CLOSE_ANSWER_MS = 2_000;

/**
 * `ws` hands its options to the request of Node; its types leave the header cap out, and the
 * deadline of the close.
 */
type DialOptions = ClientOptions & { maxHeaderSize: number; closeTimeout: number };

/**
 * What `ws` dials with for these options: only what they set, over the defaults of `ws`. The
 * signal ends the attempt's tunnel to a proxy.
 */
export function dialOptionsOf(options: WsClientOptions, signal?: AbortSignal): DialOptions {
    const agent = proxyAgentOf(options.proxy, signal);

    return {
        handshakeTimeout: options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS,
        maxHeaderSize: MAX_HEADER_BYTES,
        closeTimeout: CLOSE_ANSWER_MS,
        ...tlsOptionsOf(options.tls),
        // Behind a proxy the name is the proxy's to resolve.
        ...(agent === undefined ? { lookup: loopbackLookup } : { agent }),
        ...(options.headers === undefined ? {} : { headers: options.headers }),
        ...(options.maximumPayloadBytes === undefined
            ? {}
            : { maxPayload: options.maximumPayloadBytes }),
        ...(options.verifyCertificate === false ? { rejectUnauthorized: false } : {}),
        ...(options.bytesOnly === true ? { skipUTF8Validation: true } : {}),
    };
}
