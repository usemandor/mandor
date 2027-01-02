/** What a gRPC connection puts on the timeline about one call. */
export type GrpcFrameKind =
    | 'start'
    /** The server has no stream free: the call has not gone out yet. */
    | 'waiting'
    | 'metadata'
    | 'message'
    /** This side said it sends no more. */
    | 'half-close'
    /** A message arrived that the contract cannot read. */
    | 'unreadable'
    | 'end'
    /** The connection was cut with the call in flight; nobody knows how it ended. */
    | 'lost';

/** How a call ended, as the server said it or as this side saw it happen. */
export type GrpcStatus = {
    code: number;
    name: string;
    message: string;
    source: 'server' | 'client';
};

export type GrpcCallFrame = {
    frame: GrpcFrameKind;
    callId: string;
    /** `package.Service/Method`. */
    method: string;
    status?: GrpcStatus | undefined;
};
