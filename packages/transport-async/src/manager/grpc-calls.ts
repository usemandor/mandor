import type { GrpcChannel } from '@mandor/grpc';

import {
    cancelCall,
    cancelCalls,
    callsEnded,
    grpcChannelOf,
    endSending,
    sendOnCall,
    startCall,
} from './call-operations.js';
import type { CallRequest, SendCallRequest, StartCallRequest } from './call-requests.js';
import type { LiveConnection } from './live-connection.js';

/** The calls of the gRPC connections a manager holds; a throw is the rejection. */
export class GrpcCalls {
    constructor(private readonly held: (connectionId: string) => LiveConnection) {}

    /** The open channel of a connection, for reflection to read over it. */
    channel(connectionId: string): GrpcChannel {
        return grpcChannelOf(this.held(connectionId));
    }

    start(request: StartCallRequest): Promise<void> {
        return this.on(request.connectionId, (connection) => {
            startCall(connection, request);
        });
    }

    send(request: SendCallRequest): Promise<void> {
        return this.on(request.connectionId, (connection) => {
            sendOnCall(connection, request);
        });
    }

    end({ connectionId, callId }: CallRequest): Promise<void> {
        return this.on(connectionId, (connection) => {
            endSending(connection, callId);
        });
    }

    cancel({ connectionId, callId }: CallRequest): Promise<void> {
        return this.on(connectionId, (connection) => {
            cancelCall(connection, callId);
        });
    }

    /** Ends every call alive on a connection as cancelled by this side, and says so at once. */
    cancelAll(connectionId: string): Promise<void> {
        return this.on(connectionId, (connection) => {
            cancelCalls(connection);
            connection.batcher.flush();
            callsEnded(connection);
        });
    }

    private on(connectionId: string, act: (connection: LiveConnection) => void): Promise<void> {
        return new Promise((resolve) => {
            act(this.held(connectionId));
            resolve();
        });
    }
}
