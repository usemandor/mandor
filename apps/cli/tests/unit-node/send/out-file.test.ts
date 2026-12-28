import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { outFile } from '../../../src/send/out-file.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-out-'));
});

afterEach(() => rm(dir, { recursive: true, maxRetries: 10, force: true }));

describe('the file of --out', () => {
    it('takes the bytes of a body, held in memory or kept in a file', async () => {
        const source = join(dir, 'kept');
        const bytes = new Uint8Array([0, 255, 3]);

        await writeFile(source, bytes);

        for (const [name, body] of [
            ['held', { bytes }],
            ['copied', { file: source }],
        ] as const) {
            const out = outFile(join(dir, name));

            await out.onBody(body);

            await expect(out.close(true)).resolves.toEqual({ written: join(dir, name) });
            await expect(readFile(join(dir, name))).resolves.toEqual(Buffer.from(bytes));
        }
    });

    it('is left empty by an answer with no body, and not made with no answer', async () => {
        const answered = outFile(join(dir, 'empty'));
        const silent = outFile(join(dir, 'none'));

        await expect(answered.close(true)).resolves.toEqual({ written: join(dir, 'empty') });
        await expect(silent.close(false)).resolves.toBeNull();
        await expect(readFile(join(dir, 'empty'), 'utf8')).resolves.toBe('');
        await expect(readFile(join(dir, 'none'))).rejects.toThrow(/ENOENT/u);
    });

    it('tells why it could not be written', async () => {
        const out = outFile(join(dir, 'no', 'folder'));

        await out.onBody({ bytes: new Uint8Array([1]) });

        await expect(out.close(true)).resolves.toEqual({
            failed: expect.stringContaining('could not be written') as unknown,
        });
    });
});
