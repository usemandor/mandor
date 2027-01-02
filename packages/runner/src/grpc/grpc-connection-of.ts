import { type GrpcConnection, parseGrpcUrl } from '@mandor/grpc';
import type { GrpcBlock } from '@mandor/schema';

import type { DialNetwork } from '../network/network-for.js';
import type { DispatchContext } from '../request/dispatch-context.js';
import type { WireRequest } from '../request/resolve-request.js';

/** What a connection is made of: the resolved request and what it decided for its call. */
export type GrpcDial = {
    wire: Pick<WireRequest, 'url' | 'headers' | 'tls'>;
    call: GrpcBlock;
    maxReceiveBytes: number;
};

function tlsOf({ wire }: GrpcDial, network: DialNetwork): GrpcConnection['tls'] {
    const { verify, ...handshake } = wire.tls;

    return { ...network.tls, ...handshake, verify: verify && network.insecure !== true };
}

/** Refuses the settings no handshake can start with, as a request over HTTP is refused them. */
function assertUsableHandshake(
    { url, tls }: GrpcDial['wire'],
    transport: DispatchContext['transport'],
): void {
    if (parseGrpcUrl(url).secure) {
        transport.assertUsableTls(transport.tlsOptionsOf(tls));
    }
}

/** How the call of a request reaches its server, by the request and the machine's network. */
export async function grpcConnectionOf(
    { networkFor, transport }: Pick<DispatchContext, 'networkFor' | 'transport'>,
    { wire, call, maxReceiveBytes }: GrpcDial,
): Promise<GrpcConnection> {
    const network = await networkFor(wire.url);

    assertUsableHandshake(wire, transport);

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
