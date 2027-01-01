import type { ChannelDownReason } from '@mandor/grpc';

/** The reasons of `SocketFailureReason` a fallen channel is told with. */
type GrpcDownReason = 'rejected' | 'keepalive';

/** `rejected` on a line already open is told by the words alone. */
const REASON_OF_DOWN: Record<ChannelDownReason, GrpcDownReason> = {
    goaway: 'rejected',
    lost: 'rejected',
    keepalive: 'keepalive',
};

/** An open channel that fell: the window tells it with the words of what happened. */
export class GrpcDownError extends Error {
    readonly reason: GrpcDownReason;
    readonly answer: string;

    constructor(
        readonly down: ChannelDownReason,
        message: string,
    ) {
        super(message);
        this.name = 'GrpcDownError';
        this.reason = REASON_OF_DOWN[down];
        this.answer = message;
    }
}
