import type { GrpcConnection } from '@mandor/grpc';
import type { GrpcBlock } from '@mandor/schema';

import type { DialNetwork, NetworkFor } from '../network/network-for.js';
import type { WireRequest } from '../request/resolve-request.js';

/** What a connection is made of: the resolved request and what it decided for its call. */
export type GrpcDial = {
    wire: Pick<WireRequest, 'url' | 'headers' | 'tls'>;
    call: GrpcBlock;
    maxReceiveBytes: number;
};

function tlsOf({ wire }: GrpcDial, network: DialNetwork): GrpcConnection['tls'] {
    return { ...network.tls, verify: wire.tls.verify && network.insecure !== true };
}

/** How the call of a request reaches its server, by the request and the machine's network. */
export async function grpcConnectionOf(
    networkFor: NetworkFor,
    { wire, call, maxReceiveBytes }: GrpcDial,
): Promise<GrpcConnection> {
    const network = await networkFor(wire.url);

    return {
        url: wire.url,
        metadata: wire.headers.map(([key, value]) => ({ key, value })),
        tls: tlsOf({ wire, call, maxReceiveBytes }, network),
        proxy: network.proxy,
        authority: call.authority,
        connectTimeoutMs: call.connectTimeoutMs,
        keepaliveMs: call.keepaliveMs,
        maxReceiveBytes,
    };
}
