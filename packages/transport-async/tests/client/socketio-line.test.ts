import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { engineSocketLine, engineV2Line } from '../../src/client/socketio-line.js';

function fakeEngine(transport: Record<string, unknown>) {
    return Object.assign(new EventEmitter(), { transport, ping: vi.fn(), onClose: vi.fn() });
}

describe('the line of a Socket.IO engine', () => {
    it('is the websocket under it: its ping, its bytes and its cut', () => {
        const ws = Object.assign(new EventEmitter(), {
            ping: vi.fn(),
            terminate: vi.fn(),
            _socket: { bytesRead: 12 },
        });
        const line = engineSocketLine(fakeEngine({ ws }));
        const answered = vi.fn();

        line?.ping(answered);
        ws.emit('pong');
        line?.cut();

        expect(ws.ping).toHaveBeenCalledOnce();
        expect(answered).toHaveBeenCalledOnce();
        expect(line?.received()).toBe(12);
        expect(ws.terminate).toHaveBeenCalledOnce();
    });

    it('is none over polling, which gives a client of v4 nothing to ask with', () => {
        expect(engineSocketLine(fakeEngine({}))).toBeUndefined();
        expect(engineSocketLine(undefined)).toBeUndefined();
    });

    it('is the ping of the engine over polling in v2, answered by any packet', () => {
        const engine = fakeEngine({});
        const line = engineV2Line(engine);
        const answered = vi.fn();

        line.ping(answered);
        engine.emit('packet', { type: 'pong' });
        line.cut();

        expect(engine.ping).toHaveBeenCalledOnce();
        expect(answered).toHaveBeenCalledOnce();
        expect(line.received()).toBe(0);
        expect(engine.onClose).toHaveBeenCalledWith('ping timeout');
    });

    it('has brought nothing once the websocket let go of its socket', () => {
        const ws = Object.assign(new EventEmitter(), {
            ping: vi.fn(),
            terminate: vi.fn(),
            _socket: null,
        });

        expect(engineSocketLine(fakeEngine({ ws }))?.received()).toBe(0);
    });
});
