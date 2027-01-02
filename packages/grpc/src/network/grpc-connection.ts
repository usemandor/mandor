import type { SecureVersion } from 'node:tls';

import type { MetadataEntry } from '../metadata/metadata-entry.js';

export type GrpcTls = {
    /** PEM. Replaces the roots the system trusts. */
    ca?: string | undefined;
    cert?: string | undefined;
    key?: string | undefined;
    pfx?: Uint8Array | undefined;
    passphrase?: string | undefined;
    /** The versions the handshake is held to, and its suites. Unset leaves the runtime its own. */
    minVersion?: SecureVersion | undefined;
    maxVersion?: SecureVersion | undefined;
    ciphers?: string | undefined;
    /** Off accepts any certificate. On unless the person turns it off. */
    verify?: boolean | undefined;
};

/** How one request reaches its server. A call and a reflection of it share it. */
export type GrpcConnection = {
    url: string;
    metadata?: readonly MetadataEntry[] | undefined;
    tls?: GrpcTls | undefined;
    /** An HTTP proxy, credentials in the URL. The environment is never read. */
    proxy?: { url: string } | undefined;
    /** Goes as `:authority` and is the name the certificate is checked against. */
    authority?: string | undefined;
    /** Time to get a connection, apart from the deadline of the call. */
    connectTimeoutMs?: number | undefined;
    /**
     * Pings the connection this often, on an open channel also between calls. Off unless asked:
     * servers punish frequent pings.
     */
    keepaliveMs?: number | undefined;
    maxReceiveBytes?: number | undefined;
};

export const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

export const DEFAULT_MAX_RECEIVE_BYTES = 100 * 1024 * 1024;
