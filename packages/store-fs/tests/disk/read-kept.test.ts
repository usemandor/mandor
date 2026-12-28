import { mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { readKept } from '../../src/disk/read-kept.js';

let directory: string;
let parse: Mock<(input: unknown) => { name: string }>;

beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'mandor-read-kept-'));
    parse = vi.fn((input: unknown) => {
        if (typeof input === 'object' && input !== null && 'name' in input) {
            return { name: String(input.name) };
        }

        throw new Error('no name');
    });
});

afterEach(async () => {
    await rm(directory, { recursive: true, maxRetries: 10, force: true });
});

async function written(file: string, text: string): Promise<string> {
    const path = join(directory, file);

    await writeFile(path, text, 'utf8');

    return path;
}

describe('reading a file that is only looked at, again and again', () => {
    it('parses it once while its text is the same', async () => {
        const path = await written('one.yaml', 'name: Uno\n');

        await readKept(path, parse);

        await expect(readKept(path, parse)).resolves.toEqual({ ok: true, value: { name: 'Uno' } });
        expect(parse).toHaveBeenCalledTimes(1);
    });

    it('sees a new text under the same size and date', async () => {
        const path = await written('one.yaml', 'name: Uno\n');

        await readKept(path, parse);

        const { atime, mtime } = await stat(path);

        await writeFile(path, 'name: Dos\n', 'utf8');
        await utimes(path, atime, mtime);

        await expect(readKept(path, parse)).resolves.toEqual({ ok: true, value: { name: 'Dos' } });
    });

    it('holds only the last few files looked at', async () => {
        const first = await written('first.yaml', 'name: First\n');

        await readKept(first, parse);

        for (let index = 0; index < 16; index += 1) {
            await readKept(await written(`${String(index)}.yaml`, 'name: Other\n'), parse);
        }

        parse.mockClear();
        await readKept(first, parse);

        expect(parse).toHaveBeenCalledTimes(1);
    });

    it('answers a warning for a file it cannot load, and tries it again next time', async () => {
        const path = await written('broken.yaml', 'other: true\n');
        const missing = join(directory, 'none.yaml');

        await expect(readKept(path, parse)).resolves.toMatchObject({ ok: false });
        await expect(readKept(path, parse)).resolves.toMatchObject({ ok: false });
        await expect(readKept(missing, parse)).resolves.toMatchObject({
            ok: false,
            warning: { path: missing },
        });
        expect(parse).toHaveBeenCalledTimes(2);
    });
});
