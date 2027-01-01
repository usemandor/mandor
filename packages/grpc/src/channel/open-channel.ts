import { DEFAULT_CONNECT_TIMEOUT_MS } from '../network/grpc-connection.js';
import { GrpcLink } from '../network/grpc-link.js';

import type { ChannelOpenOptions } from './channel-open-options.js';
import { type ChannelStateHandler, tellState } from './channel-state.js';
import { connectLink } from './connect-link.js';
import { GrpcChannel } from './grpc-channel.js';

export async function openChannel(
    options: ChannelOpenOptions,
    onState: ChannelStateHandler,
): Promise<GrpcChannel> {
    const { signal, ...connection } = options;
    const link = new GrpcLink(connection);
    const timeoutMs = connection.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    const transport = await connectLink(link, { timeoutMs, signal });
    const channel = new GrpcChannel({ connection, link, transport, onState });

    tellState(onState, { kind: 'open' });

    return channel;
}
