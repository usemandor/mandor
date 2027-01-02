import { deadlineOf, earliestOf } from '../call/call-clock.js';
import { DEFAULT_CONNECT_TIMEOUT_MS } from '../network/grpc-connection.js';
import { GrpcLink } from '../network/grpc-link.js';

import { ChannelOpenError } from './channel-open-error.js';
import type { ChannelOpenOptions } from './channel-open-options.js';
import { type ChannelStateHandler, tellState } from './channel-state.js';
import { connectLink } from './connect-link.js';
import { explainReset } from './explain-reset.js';
import { GrpcChannel } from './grpc-channel.js';

export async function openChannel(
    options: ChannelOpenOptions,
    onState: ChannelStateHandler,
): Promise<GrpcChannel> {
    const { signal, ...connection } = options;
    // The channel pings by itself: the library does so only while a call is running, and when it
    // gets no answer it says no more than that the connection closed.
    const link = new GrpcLink({ ...connection, keepaliveMs: undefined });
    const timeoutMs = connection.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    const until = earliestOf(deadlineOf(timeoutMs));
    const transport = await connectLink(link, { timeoutMs, signal }).catch(
        async (error: unknown) => {
            if (!(error instanceof ChannelOpenError)) {
                throw error;
            }

            const end = await explainReset(error.end, connection, { until, signal });

            throw new ChannelOpenError(end);
        },
    );
    const channel = new GrpcChannel({ connection, link, transport, onState });

    tellState(onState, { kind: 'open' });

    return channel;
}
