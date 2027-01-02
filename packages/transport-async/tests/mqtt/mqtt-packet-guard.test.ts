import { generate } from 'mqtt-packet';
import { describe, expect, it } from 'vitest';

import { packetGuard } from '../../src/mqtt/mqtt-packet-guard.js';

const CONNACK = generate({ cmd: 'connack', sessionPresent: false, returnCode: 0 });

function publishOf(bytes: number): Buffer {
    return generate({
        cmd: 'publish',
        topic: 't',
        payload: Buffer.alloc(bytes),
        qos: 0,
        dup: false,
        retain: false,
    });
}

describe('what the guard reads off the headers', () => {
    it('follows packets that arrive a byte at a time', () => {
        const inspect = packetGuard(1_000);
        const stream = Buffer.concat([CONNACK, publishOf(500), publishOf(0), publishOf(900)]);

        expect([...stream].map((byte) => inspect(Buffer.from([byte])))).not.toContainEqual(
            expect.anything(),
        );
        expect(inspect(publishOf(2_000).subarray(0, 3))).toMatchObject({ reason: 'too-large' });
    });

    it('holds a message to the cap and the other packets to its floor', () => {
        const inspect = packetGuard(10);
        // A SUBACK of 100 bytes, far past the cap of a message.
        const answer = Buffer.concat([Buffer.from([0x90, 100]), Buffer.alloc(100)]);

        expect(inspect(Buffer.concat([CONNACK, answer]))).toBeUndefined();
        expect(inspect(publishOf(20))).toMatchObject({ reason: 'too-large' });
    });

    it('cuts a packet of control past the floor', () => {
        const inspect = packetGuard(10);

        inspect(CONNACK);

        expect(inspect(Buffer.from([0x90, 0x81, 0x80, 0x04]))).toMatchObject({
            reason: 'too-large',
        });
    });

    it('takes nothing but a CONNACK first', () => {
        expect(packetGuard(10)(Buffer.from('HTTP/1.1 200 OK'))).toMatchObject({
            reason: 'foreign',
        });
    });

    it('refuses a length that never ends', () => {
        const inspect = packetGuard(10);

        inspect(CONNACK);

        expect(inspect(Buffer.from([0x30, 0x80, 0x80, 0x80, 0x80]))).toMatchObject({
            reason: 'protocol',
        });
    });
});
