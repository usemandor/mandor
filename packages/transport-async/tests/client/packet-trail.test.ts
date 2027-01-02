import { EventEmitter } from 'node:events';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { PacketTrail } from '../../src/client/packet-trail.js';

type Written = (error?: Error | null) => void;

/** A websocket that keeps what it is handed until the test says what became of it. */
function heldLine() {
    const written: Written[] = [];

    return {
        send: (_data: unknown, _options: unknown, done: Written) => {
            written.push(done);
        },
        terminate: vi.fn(),
        written,
    };
}

/** An engine as the library leaves it: it says each packet it queues, and writes when told. */
function engineOver(ws?: ReturnType<typeof heldLine>) {
    const carrier = {
        ws,
        write(packets: object[]) {
            packets.forEach((packet) => ws?.send(packet, {}, () => undefined));
        },
    };

    return Object.assign(new EventEmitter(), { transport: carrier });
}

describe('the trail of an emission', () => {
    it('refuses one the engine does not take, since nothing would ever say it left', () => {
        const trail = new PacketTrail();

        trail.watch(engineOver(heldLine()));

        expect(() => {
            trail.follow(vi.fn(), vi.fn());
        }).toThrow(/send/u);
    });

    it('tells once of an emission of several packets, whichever of them was lost', () => {
        const ws = heldLine();
        const engine = engineOver(ws);
        const trail = new PacketTrail();
        const unsent = vi.fn();
        const packets = [{}, {}, {}];

        trail.watch(engine);

        trail.follow(() => {
            packets.forEach((packet) => engine.emit('packetCreate', packet));
            engine.transport.write(packets);
        }, unsent);

        ws.written[0]?.(null);
        expect(unsent).not.toHaveBeenCalled();

        ws.written[1]?.(new Error('gone'));
        ws.written[2]?.(new Error('gone'));
        engine.emit('close', 'transport close');

        expect(unsent).toHaveBeenCalledTimes(1);
    });

    /** After a heartbeat runs out the library only asks the line to close, and it may yet write. */
    it('cuts the line of an engine that ended on its own, so what it held is truly lost', () => {
        const ws = heldLine();
        const engine = engineOver(ws);
        const trail = new PacketTrail();
        const unsent = vi.fn();

        trail.watch(engine);
        trail.follow(() => engine.emit('packetCreate', {}), unsent);
        engine.emit('close', 'ping timeout');

        expect(ws.terminate).toHaveBeenCalledTimes(1);
        expect(unsent).toHaveBeenCalledTimes(1);
    });

    it('says nothing of what an engine asked to end is still writing', () => {
        const ws = heldLine();
        const engine = engineOver(ws);
        const trail = new PacketTrail();
        const unsent = vi.fn();
        const packet = {};

        trail.watch(engine);
        trail.follow(() => {
            engine.emit('packetCreate', packet);
            engine.transport.write([packet]);
        }, unsent);
        engine.emit('close', 'forced close');
        ws.written[0]?.(new Error('gone'));

        expect(ws.terminate).not.toHaveBeenCalled();
        expect(unsent).not.toHaveBeenCalled();
    });

    it('follows the packets on to the websocket the engine moves to', () => {
        const ws = heldLine();
        const engine = engineOver();
        const trail = new PacketTrail();
        const unsent = vi.fn();
        const packet = {};

        trail.watch(engine);
        engine.transport = engineOver(ws).transport;
        engine.emit('upgrade');
        trail.follow(() => {
            engine.emit('packetCreate', packet);
            engine.transport.write([packet]);
        }, unsent);
        ws.written[0]?.(new Error('gone'));

        expect(unsent).toHaveBeenCalledTimes(1);
    });

    it('leaves the packets of the engine itself alone', () => {
        const ws = heldLine();
        const engine = engineOver(ws);
        const pong = {};

        new PacketTrail().watch(engine);
        engine.emit('packetCreate', pong);
        engine.transport.write([pong]);

        expect(() => {
            ws.written[0]?.(new Error('gone'));
        }).not.toThrow();
    });
});

describe('the emissions a close waits for', () => {
    /** A trail with one emission of one packet that its websocket has yet to write. */
    function holding() {
        const ws = heldLine();
        const engine = engineOver(ws);
        const trail = new PacketTrail();
        const unsent = vi.fn();
        const packet = {};

        trail.watch(engine);
        trail.follow(() => {
            engine.emit('packetCreate', packet);
            engine.transport.write([packet]);
        }, unsent);

        return { engine, trail, unsent, ws };
    }

    afterEach(() => {
        vi.useRealTimers();
    });

    it('are waited for by nobody when there is none', () => {
        const done = vi.fn();

        new PacketTrail().settle(1_000, done);

        expect(done).toHaveBeenCalledTimes(1);
    });

    it('are waited for until the websocket has written them', () => {
        vi.useFakeTimers();

        const { trail, unsent, ws } = holding();
        const done = vi.fn();

        trail.settle(1_000, done);
        expect(done).not.toHaveBeenCalled();
        ws.written[0]?.(null);

        expect(done).toHaveBeenCalledTimes(1);
        expect(unsent).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('are lost with their line once the wait runs out, and said so before it is over', () => {
        vi.useFakeTimers();

        const { trail, unsent, ws } = holding();
        const done = vi.fn(() => {
            expect(unsent).toHaveBeenCalledTimes(1);
        });

        trail.settle(1_000, done);
        vi.advanceTimersByTime(1_000);

        expect(ws.terminate).toHaveBeenCalledTimes(1);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('stop the wait when the line drops, which loses them', () => {
        vi.useFakeTimers();

        const { engine, trail, unsent } = holding();
        const done = vi.fn();

        trail.settle(1_000, done);
        engine.emit('close', 'transport error');

        expect(unsent).toHaveBeenCalledTimes(1);
        expect(done).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('are waited for no more once the socket is left at once', () => {
        vi.useFakeTimers();

        const { trail, ws } = holding();
        const done = vi.fn();

        trail.settle(1_000, done);
        trail.stop();
        ws.written[0]?.(null);

        expect(done).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });
});
