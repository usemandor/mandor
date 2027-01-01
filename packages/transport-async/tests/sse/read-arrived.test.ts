import { PassThrough, type Transform } from 'node:stream';
import { createGunzip, gzipSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { readArrived } from '../../src/sse/read-arrived.js';

type Heard = { text: string; line: Error | undefined; coding: Error | undefined };

/** All that is heard of a body, once its end is told. */
function heardOf(wire: PassThrough, decoders: Transform[]): Promise<Heard> {
    const chunks: Buffer[] = [];

    return new Promise((resolve) => {
        readArrived(wire, decoders, {
            data: (chunk) => {
                chunks.push(chunk);
            },
            end: (line, coding) => {
                resolve({ text: Buffer.concat(chunks).toString(), line, coding });
            },
        });
    });
}

/** A body whose line broke before anyone read it, with everything it carried still inside. */
function brokenBody(carried: Buffer, cut: Error): PassThrough {
    const wire = new PassThrough();

    wire.on('error', () => undefined);
    wire.write(carried);
    wire.destroy(cut);

    return wire;
}

describe('reading what arrived of a body', () => {
    it('gives what a body already broken still held, then the cut', async () => {
        const cut = new Error('cut');

        await expect(heardOf(brokenBody(Buffer.from('held'), cut), [])).resolves.toEqual({
            text: 'held',
            line: cut,
            coding: undefined,
        });
    });

    it('decodes what a broken body held before it tells the cut', async () => {
        const cut = new Error('cut');

        await expect(heardOf(brokenBody(gzipSync('held'), cut), [createGunzip()])).resolves.toEqual(
            { text: 'held', line: cut, coding: undefined },
        );
    });

    it('tells what a decoder could not read of a body that ended', async () => {
        const wire = new PassThrough();
        const heard = heardOf(wire, [createGunzip()]);

        wire.end('not packed');

        await expect(heard).resolves.toMatchObject({
            text: '',
            line: undefined,
            coding: { code: 'Z_DATA_ERROR' },
        });
    });
});
