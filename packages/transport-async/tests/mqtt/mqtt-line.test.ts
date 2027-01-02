import { Duplex } from 'node:stream';

import { generate } from 'mqtt-packet';
import { describe, expect, it } from 'vitest';

import { MqttLine, type MqttLineOptions } from '../../src/mqtt/mqtt-line.js';

const CONNACK = generate({ cmd: 'connack', sessionPresent: false, returnCode: 0 });

/** A socket of the test: what is written is kept, and what arrives is pushed by hand. */
function socket() {
    const written: Buffer[] = [];
    const calls: string[] = [];
    const stream = new Duplex({
        read: () => undefined,
        write: (chunk: Buffer, _, done) => {
            written.push(chunk);
            done();
        },
    });

    stream.on('pause', () => calls.push('pause'));
    stream.on('resume', () => calls.push('resume'));

    return { stream, written, calls };
}

function lineOver(stream: Duplex, options: Partial<MqttLineOptions> = {}) {
    const failures: Error[] = [];
    const line = new MqttLine(stream, {
        cap: 1_000,
        onFailure: (error) => {
            failures.push(error);
        },
        ...options,
    });

    return { line, failures };
}

function written(line: MqttLine, chunk: Buffer): Promise<Error | null | undefined> {
    return new Promise((resolve) => {
        line.write(chunk, resolve);
    });
}

describe('the line the library speaks over', () => {
    it('rewrites the first packet once it is whole, and no other', async () => {
        const { stream, written: sent } = socket();
        const { line } = lineOver(stream, { rewriteConnect: (packet) => packet.subarray(0, 4) });
        const first = Buffer.from([0x10, 4, 1, 2, 3, 4]);

        await written(line, first.subarray(0, 1));
        await written(line, first.subarray(1, 3));

        expect(sent).toEqual([]);

        await written(line, first.subarray(3));
        await written(line, Buffer.from([9]));

        expect(Buffer.concat(sent)).toEqual(Buffer.from([0x10, 4, 1, 2, 9]));
    });

    it('sends as one what the library writes field by field', async () => {
        const { stream, written: sent } = socket();
        const { line } = lineOver(stream);

        line.cork();
        line.write(Buffer.from([1]));
        line.write(Buffer.from([2]));

        const last = written(line, Buffer.from([3]));

        line.uncork();
        await last;

        expect(sent).toEqual([Buffer.from([1, 2, 3])]);
    });

    it('answers a write of no bytes once the ones before it left', async () => {
        const held: (() => void)[] = [];
        const stream = new Duplex({
            read: () => undefined,
            write: (_chunk, _, done) => held.push(done),
        });
        const { line } = lineOver(stream);
        let answered = false;

        line.cork();
        line.write(Buffer.alloc(100_000));

        const nothing = written(line, Buffer.alloc(0)).then(() => {
            answered = true;
        });

        line.uncork();
        await new Promise((resolve) => setImmediate(resolve));

        expect(answered).toBe(false);

        held[0]?.();
        await nothing;

        expect(held).toHaveLength(1);
    });

    it('stops the socket while nobody reads, and lets it go on when somebody does', async () => {
        const { stream, calls } = socket();
        const { line } = lineOver(stream, { cap: 100_000 });
        const flood = Buffer.concat([
            CONNACK,
            generate({
                cmd: 'publish',
                topic: 't',
                payload: Buffer.alloc(90_000),
                qos: 0,
                dup: false,
                retain: false,
            }),
        ]);

        stream.push(flood);
        await new Promise((resolve) => setImmediate(resolve));

        expect(stream.isPaused()).toBe(true);

        line.resume();
        await new Promise((resolve) => setImmediate(resolve));

        expect(stream.isPaused()).toBe(false);
        expect(calls).toContain('pause');
    });

    it('says once what cannot be read on, and hands none of it over', async () => {
        const { stream } = socket();
        const { line, failures } = lineOver(stream);
        const read: Buffer[] = [];

        line.on('data', (chunk: Buffer) => read.push(chunk));
        stream.push(Buffer.from('nope'));
        stream.push(CONNACK);
        await new Promise((resolve) => setImmediate(resolve));

        expect(failures).toMatchObject([{ reason: 'foreign' }]);
        expect(read).toEqual([]);
    });

    it('says the failure of the socket, and answers no write on a gone one', async () => {
        const { stream } = socket();
        const { line, failures } = lineOver(stream);

        line.on('error', () => undefined);
        stream.destroy(new Error('reset'));

        await expect(written(line, Buffer.alloc(0))).resolves.toBeInstanceOf(Error);
        expect(failures).toMatchObject([{ message: 'reset' }]);

        line.end();
    });
});
