import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import { hearV2Failures, hearV2ServerErrors } from '../../src/client/hear-v2-failures.js';
import { SocketIoRefusedError } from '../../src/client/socketio-refused-error.js';

/** A v2 socket as its errors are heard, and what was told of it. */
function hearing(connected: boolean): { socket: EventEmitter; told: Error[]; said: unknown[] } {
    const socket = Object.assign(new EventEmitter(), { connected });
    const told: Error[] = [];
    const said: unknown[] = [];

    const listener = (event: string, data: unknown): void => {
        said.push([event, data]);
    };

    hearV2Failures(socket, (error) => {
        told.push(error);
    });
    hearV2ServerErrors(socket, [listener]);

    return { socket, told, said };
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

    it('hands on what the server says is wrong on a joined socket, which is no failure', () => {
        const { socket, told, said } = hearing(true);

        socket.emit('error', 'no');

        expect(said).toEqual([['error', 'no']]);
        expect(told).toEqual([]);
    });

    it('takes no error of this side on a joined socket for one the server wrote', () => {
        const { socket, told, said } = hearing(true);

        socket.emit('error', new Error('transport'));

        expect(said).toEqual([]);
        expect(told).toEqual([]);
    });
});
