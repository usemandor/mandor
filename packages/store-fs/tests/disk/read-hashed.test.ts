import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { contentHashOf } from '../../src/disk/content-hash.js';
import { FileReadError } from '../../src/disk/file-read-error.js';
import { readHashed } from '../../src/disk/read-hashed.js';

const named = z.object({ name: z.string() });

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-read-hashed-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('reading a file with the hash of its text', () => {
    /** One read for both: a hash taken from a second read could belong to a later text. */
    it('answers the value and the hash of the very text it parsed', async () => {
        const text = '# kept\nname: Pedidos\n';
        const path = join(dir, 'item.yaml');

        await writeFile(path, text);

        expect(await readHashed(path, (input) => named.parse(input))).toEqual({
            value: { name: 'Pedidos' },
            hash: contentHashOf(text),
        });
    });

    it('refuses a file that is not there', async () => {
        await expect(
            readHashed(join(dir, 'missing.yaml'), (input) => named.parse(input)),
        ).rejects.toBeInstanceOf(FileReadError);
    });

    it('refuses a text that is not what the parser asks', async () => {
        const path = join(dir, 'item.yaml');

        await writeFile(path, 'name: [\n');

        await expect(readHashed(path, (input) => named.parse(input))).rejects.toBeInstanceOf(
            FileReadError,
        );
    });
});
