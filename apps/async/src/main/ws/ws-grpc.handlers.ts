import type { HandlerIpc } from '@mandor/host';
import { CHANNELS, type Channel } from '@mandor/ipc';
import { createChannelContracts } from '@mandor/runner';

import {
    cancelCallOverSocket,
    endCallOverSocket,
    sendOnCallOverSocket,
    startCallOverSocket,
    type CallDeps,
} from './call-sockets.js';
import { createCallTurns } from './call-turns.js';
import { readContractOverSocket } from './grpc-contract-over-socket.js';
import type { OperationDeps } from './operation-sockets.js';

type Answer = (deps: CallDeps, raw: unknown) => Promise<unknown>;

const ANSWERS: readonly (readonly [Channel, Answer])[] = [
    [CHANNELS.wsGrpcContract, readContractOverSocket],
    [CHANNELS.wsCallStart, startCallOverSocket],
    [CHANNELS.wsCallSend, sendOnCallOverSocket],
    [CHANNELS.wsCallEnd, endCallOverSocket],
    [CHANNELS.wsCallCancel, cancelCallOverSocket],
];

/**
 * The five channels of a gRPC connection beyond the ones every socket has: the contract its
 * methods are picked from, and the start, the messages, the end of the sending and the cancel of
 * each call. They take what the socket handlers already hold.
 */
export function registerWsGrpcHandlers(ipc: HandlerIpc, sockets: OperationDeps): () => void {
    const deps = { ...sockets, contracts: createChannelContracts(), turns: createCallTurns() };

    for (const [channel, answer] of ANSWERS) {
        ipc.handle(channel, (_event, raw) => answer(deps, raw));
    }

    return () => {
        for (const [channel] of ANSWERS) {
            ipc.removeHandler(channel);
        }
    };
}
