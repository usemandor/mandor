import type { ChannelOpenOptions } from './channel-open-options.js';
import type { ChannelStateHandler } from './channel-state.js';
import type { GrpcChannel } from './grpc-channel.js';

/**
 * Opens a connection that stays. Resolves once the server has answered over HTTP/2; `onState` is
 * told when it opens, falls and closes. Rejects with a `ChannelOpenError`, or before dialling
 * with the error of what the request cannot be sent with.
 */
export async function openGrpcChannel(
    options: ChannelOpenOptions,
    onState: ChannelStateHandler,
): Promise<GrpcChannel> {
    const { openChannel } = await import('./open-channel.js');

    return openChannel(options, onState);
}
