import type { SocketManager } from '../../../../../src/main/ws/socket-manager.js';

/** The calls of a port double none of whose tests makes one. */
export function idleCalls(): SocketManager['calls'] {
    return {
        channel: () => {
            throw new Error('no channel in this port');
        },
        start: () => Promise.resolve(),
        send: () => Promise.resolve(),
        end: () => Promise.resolve(),
        cancel: () => Promise.resolve(),
    };
}
