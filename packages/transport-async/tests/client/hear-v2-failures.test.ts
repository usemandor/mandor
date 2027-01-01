import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import { hearV2Failures } from '../../src/client/hear-v2-failures.js';
import { SocketIoRefusedError } from '../../src/client/socketio-refused-error.js';

/** A v2 socket as its failures are heard, and what was told of it. */
function hearing(connected: boolean): { socket: EventEmitter; told: Error[] } {
    const socket = Object.assign(new EventEmitter(), { connected });
    const told: Error[] = [];

    hearV2Failures(socket, (error) => {
        told.push(error);
    });

    return { socket, told };
}

describe('the failed attempts of a v2 socket (hear-v2-failures)', () => {
    it('tells what the engine said as an error', () => {
        const { socket, told } = hearing(false);

        socket.emit('connect_error', 'xhr poll error');

        expect(told).toEqual([new Error('xhr poll error')]);
    });

    it('tells a namespace that turns the socket down before it joined', () => {
        const { socket, told } = hearing(false);

        socket.emit('error', 'no');

        expect(told[0]).toBeInstanceOf(SocketIoRefusedError);
    });

    it('leaves an error of a joined socket alone', () => {
        const { socket, told } = hearing(true);

        socket.emit('error', 'no');

        expect(told).toEqual([]);
    });
});
