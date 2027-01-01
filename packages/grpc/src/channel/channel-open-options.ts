import type { GrpcConnection } from '../network/grpc-connection.js';

export type ChannelOpenOptions = GrpcConnection & {
    /** Gives up the opening. An open channel is closed with `close`. */
    signal?: AbortSignal | undefined;
};
