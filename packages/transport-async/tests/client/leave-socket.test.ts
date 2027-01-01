import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { leaveSocket } from '../../src/client/leave-socket.js';

function fakeSocket() {
    return Object.assign(new EventEmitter(), { close: vi.fn(), terminate: vi.fn() });
}

describe('leaveSocket', () => {
    it('says 1001 to an open socket and does not cut it under the frame', () => {
        const socket = fakeSocket();

        leaveSocket(socket, { state: 'open', writable: true, attempt: undefined });
        socket.emit('close');

        expect(socket.close).toHaveBeenCalledExactlyOnceWith(1001);
        expect(socket.terminate).not.toHaveBeenCalled();
    });

    it('cuts an attempt in flight, its tunnel included', () => {
        const socket = fakeSocket();
        const attempt = new AbortController();

        leaveSocket(socket, { state: 'connecting', writable: false, attempt });

        expect(attempt.signal.aborted).toBe(true);
        expect(socket.terminate).toHaveBeenCalledOnce();
        expect(socket.close).not.toHaveBeenCalled();
    });

    it('leaves a socket that already ended alone', () => {
        const socket = fakeSocket();

        leaveSocket(socket, { state: 'closed', writable: false, attempt: undefined });

        expect(socket.terminate).not.toHaveBeenCalled();
    });
});
