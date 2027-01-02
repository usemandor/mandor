import { channel } from 'node:diagnostics_channel';
import { EventEmitter } from 'node:events';
import { Socket } from 'node:net';
import { deflateSync, gzipSync } from 'node:zlib';

import { describe, expect, it, vi } from 'vitest';

import { FrameQueue } from '../../src/wire/frame-queue.js';
import { inflateFrame } from '../../src/wire/inflate-frame.js';
import { stopWatching, watchWire } from '../../src/wire/watch-wire.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { frameOf } from '../support/raw-server.js';

function fakeStream() {
    return Object.assign(new EventEmitter(), {
        destroyed: false,
        aborted: false,
        closed: false,
        destroy: vi.fn(),
    });
}

describe('FrameQueue', () => {
    it('cuts messages however the bytes are split', () => {
        const queue = new FrameQueue(100);
        const bytes = Buffer.concat([frameOf(Buffer.from('ab')), frameOf(Buffer.from('c'), true)]);

        for (const byte of bytes) {
            queue.write(Buffer.from([byte]));
        }

        expect(queue.shift()).toEqual({ compressed: false, bytes: Buffer.from('ab') });
        expect(queue.shift()).toEqual({ compressed: true, bytes: Buffer.from('c') });
        expect(queue.shift()).toBeUndefined();
    });

    it('does not copy what came in one piece, however many messages it holds', () => {
        const queue = new FrameQueue(100);
        const chunk = Buffer.concat([frameOf(Buffer.from('a')), frameOf(Buffer.from('b'))]);
        const joins = vi.spyOn(Buffer, 'concat');

        queue.write(chunk);

        const copies = joins.mock.calls.length;

        joins.mockRestore();
        expect(copies).toBe(0);
        expect([queue.shift()?.bytes.toString(), queue.shift()?.bytes.toString()]).toEqual([
            'a',
            'b',
        ]);
    });

    it('hands over what arrived of a message still not whole', () => {
        const queue = new FrameQueue(100);

        expect(queue.unfinished()).toBeUndefined();

        queue.write(frameOf(Buffer.from('abc')).subarray(0, 6));
        queue.write(Buffer.from('b'));

        expect(queue.unfinished()).toEqual(Buffer.from('ab'));
    });

    it('reads nothing more after a message over the limit', () => {
        const queue = new FrameQueue(1);

        queue.write(frameOf(Buffer.from('ab')));
        queue.write(frameOf(Buffer.from('c')));

        expect(queue.shift()).toBeUndefined();
    });
});

describe('inflateFrame', () => {
    const bytes = Buffer.from('hello');

    it('opens gzip and deflate and leaves plain messages as they are', () => {
        const gzip = { compressed: true, bytes: gzipSync(bytes) };
        const deflate = { compressed: true, bytes: deflateSync(bytes) };

        expect(inflateFrame(gzip, 'gzip', 100)).toEqual(bytes);
        expect(inflateFrame(deflate, 'deflate', 100)).toEqual(bytes);
        expect(inflateFrame({ compressed: false, bytes }, 'identity', 1)).toBe(bytes);
    });

    it('says the encoding it does not know, and holds the limit once open', () => {
        const frame = { compressed: true, bytes: gzipSync(bytes) };

        expect(() => inflateFrame(frame, 'snappy', 100)).toThrow('compressed with "snappy"');
        expect(() => inflateFrame(frame, 'gzip', 2)).toThrow();
    });
});

describe('WireRecord', () => {
    it('says nothing of a stream it never had', async () => {
        const record = new WireRecord(100);

        await record.settled();

        expect(record.isWritable()).toBe(false);
        expect(record.streamed).toBe(false);
    });

    it('reads the headers and messages of the stream', () => {
        const record = new WireRecord(100);
        const stream = fakeStream();
        const streaming = vi.fn();

        record.whenStreaming(streaming);
        record.addStream(stream);
        stream.emit('response', { ':status': 200 }, 4, [':status', '200']);
        stream.emit('data', frameOf(Buffer.from('a')));

        expect(streaming).toHaveBeenCalledOnce();
        expect(record.streamed).toBe(true);
        expect(record.isWritable()).toBe(true);
        expect(record.serverStatus()).toBeUndefined();
        expect(record.encoding).toBe('identity');
        expect(record.frames.shift()?.bytes.toString()).toBe('a');
    });

    it('waits for the stream to close and reads the status of its trailers', async () => {
        const record = new WireRecord(100);
        const stream = fakeStream();

        record.addStream(stream);
        stream.emit('trailers', {}, 5, ['grpc-status', '7']);

        const settled = record.settled();

        stream.emit('close');
        await settled;
        stream.closed = true;
        await record.settled();

        expect(record.serverStatus()).toBe(7);
    });

    it('reads a grpc-status that is not a number as none it knows', () => {
        const record = new WireRecord(100);

        expect(record.statusText()).toBeUndefined();

        record.trailers = ['grpc-status', '1.5'];

        expect(record.statusText()).toBe('1.5');
        expect(record.serverStatus()).toBeNaN();
    });

    it.each([
        [200, 'application/grpc', false],
        [200, 'application/grpc+json', false],
        [200, 'Application/GRPC;charset=utf-8', false],
        [200, 'application/grpc-web', true],
        [200, undefined, true],
        [503, 'application/grpc', true],
        [undefined, undefined, false],
    ])('tells a %s with %s from gRPC', (httpStatus, contentType, foreign) => {
        const record = new WireRecord(100);

        record.httpStatus = httpStatus;
        record.contentType = contentType;

        expect(record.foreign).toBe(foreign);
    });

    it('takes headers that end the response as the trailers', () => {
        const record = new WireRecord(100);
        const stream = fakeStream();

        record.addStream(stream);
        stream.emit('response', { ':status': 200, 'grpc-encoding': 'gzip' }, 1, [
            'grpc-status',
            '0',
        ]);

        expect(record.responseHeaders).toEqual([]);
        expect(record.serverStatus()).toBe(0);
        expect(record.encoding).toBe('gzip');
    });

    it('notes what the proxy answered and destroys what it holds', () => {
        const record = new WireRecord(100);
        const request = new EventEmitter();
        const other = new EventEmitter();
        const socket = new Socket();
        const destroyed = vi.spyOn(socket, 'destroy');

        record.dial.addProxyRequest(Object.assign(request, { method: 'CONNECT' }));
        record.dial.addProxyRequest(Object.assign(other, { method: 'GET' }));
        request.emit('connect', { statusCode: 407 });
        record.dial.addSocket(socket);
        socket.emit('connect');
        record.dial.destroy();

        expect(record.dial.proxyStatus).toBe(407);
        expect(other.listenerCount('connect')).toBe(0);
        expect(record.dial.connected).toBe(true);
        expect(destroyed).toHaveBeenCalledOnce();
    });
});

describe('watchWire', () => {
    it('writes into the record of the call only what that call causes', () => {
        const first = new WireRecord(1);
        const second = new WireRecord(1);
        const added = vi.spyOn(first.dial, 'addSocket');
        const other = vi.spyOn(second.dial, 'addSocket');
        const publish = () => {
            channel('net.client.socket').publish({ socket: new Socket() });
        };

        watchWire(first, publish);
        watchWire(second, () => undefined);
        publish();
        stopWatching();
        watchWire(first, publish);
        stopWatching();
        stopWatching();

        expect(added).toHaveBeenCalledTimes(2);
        expect(other).not.toHaveBeenCalled();
    });
});
