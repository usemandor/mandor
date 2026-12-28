import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readGivenFile, readGivenPath } from '../../../src/cli/read-given-path.js';
import { UsageError } from '../../../src/cli/usage-error.js';

const ON = new AbortController().signal;

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-given-path-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('readGivenPath', () => {
    it('reads a file under its own name, and a folder as all it holds', async () => {
        await mkdir(join(dir, 'inside'));
        await writeFile(join(dir, 'one.txt'), 'first');
        await writeFile(join(dir, 'inside', 'two.txt'), 'second');

        expect(await readGivenPath('import', join(dir, 'one.txt'), ON)).toEqual([
            { path: 'one.txt', text: 'first' },
        ]);
        expect(await readGivenPath('import', dir, ON)).toEqual([
            { path: 'inside/two.txt', text: 'second' },
            { path: 'one.txt', text: 'first' },
        ]);
    });

    it('takes a path that cannot be read as the command written wrong, naming the command', async () => {
        const missing = join(dir, 'missing.txt');

        await expect(readGivenPath('validate', missing, ON)).rejects.toThrow(
            new UsageError(`validate cannot read "${missing}".`),
        );
    });

    it('refuses what is past what a command reads, saying the limits and the command', async () => {
        const huge = join(dir, 'capture.har');

        // Sparse: the size is there and the disk holds nothing.
        await writeFile(huge, '', 'utf8');
        await truncate(huge, 256 * 1024 * 1024 + 1);

        await expect(readGivenPath('validate', huge, ON)).rejects.toThrow(
            new UsageError(
                `validate reads up to 256 MB a file and 1 GB in all: "${huge}" holds more.`,
            ),
        );
    });

    it('ends with the reason of its signal when the run was cut, not as a path unread', async () => {
        await writeFile(join(dir, 'one.txt'), 'first');

        await expect(
            readGivenPath('import', join(dir, 'one.txt'), AbortSignal.abort()),
        ).rejects.toMatchObject({ name: 'AbortError' });
    });
});

describe('readGivenFile', () => {
    it('reads the one file a path names', async () => {
        await writeFile(join(dir, 'one.txt'), 'first');

        expect(await readGivenFile('validate', join(dir, 'one.txt'), ON)).toEqual({
            path: 'one.txt',
            text: 'first',
        });
    });

    it('does not read a folder, which a command that takes a file never means', async () => {
        await writeFile(join(dir, 'one.txt'), 'first');

        await expect(readGivenFile('validate', dir, ON)).rejects.toThrow(
            new UsageError(`validate takes a file, and "${dir}" is not one.`),
        );
    });

    it('says it cannot read a file that is not there', async () => {
        const missing = join(dir, 'missing.txt');

        await expect(readGivenFile('validate', missing, ON)).rejects.toThrow(
            new UsageError(`validate cannot read "${missing}".`),
        );
    });
});
