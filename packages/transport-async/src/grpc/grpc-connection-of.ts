import type { GrpcConnection } from '@mandor/grpc';

import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import type { GrpcClientOptions } from './grpc-client-options.js';

/** What the engine dials with, for these options. The headers go as metadata of every call. */
export function dialledGrpcConnection(url: string, options: GrpcClientOptions): GrpcConnection {
    const { headers = {}, settings = {}, tls, verifyCertificate } = options;

    return {
        url,
        metadata: Object.entries(headers).map(([key, value]) => ({ key, value })),
        tls: { ...tls, ...(verifyCertificate === false ? { verify: false } : {}) },
        proxy: options.proxy,
        authority: settings.authority,
        keepaliveMs: settings.keepaliveMs,
        connectTimeoutMs: options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS,
        maxReceiveBytes: options.maximumPayloadBytes,
    };
}
