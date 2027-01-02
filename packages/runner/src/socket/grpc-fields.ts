import type { WsOpenRequest } from '@mandor/ipc';
import { resolvedGrpc } from '@mandor/schema';
import type { AuthParts } from '@mandor/vars';

import { GrpcSendError } from '../grpc/grpc-send-error.js';
import type { SocketOpenRequest } from './socket-requests.js';

/**
 * What only a gRPC connection is opened with. Its metadata are the headers of the handshake; an
 * auth that signs an HTTP request has none to sign, and is refused before anything is dialed.
 */
export function grpcOpenFields(
    input: Pick<WsOpenRequest, 'grpc' | 'transport'>,
    signing: AuthParts['signing'],
    resolve: (text: string) => string,
): Pick<SocketOpenRequest, 'grpc'> {
    if (input.transport !== 'grpc') {
        return {};
    }

    if (signing !== undefined) {
        throw new GrpcSendError('grpc-signing', 'this auth signs an HTTP request');
    }

    const { authority, deadlineMs, includeDefaults, keepaliveMs } = resolvedGrpc({
        grpc: input.grpc,
    });

    return {
        grpc: {
            ...(authority === undefined ? {} : { authority: resolve(authority) }),
            ...(deadlineMs === undefined ? {} : { deadlineMs }),
            ...(keepaliveMs === undefined ? {} : { keepaliveMs }),
            includeDefaults,
        },
    };
}
