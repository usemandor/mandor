import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { checkExport } from '../../../src/export/check-export.js';
import { testIo } from '../support/test-io.js';

let dir: string;

const ONE = [{ path: 'shop.yaml', text: 'one\n' }];
const MANY = [
    { path: 'a/list.yml', text: 'list\n' },
    { path: 'b/get.yml', text: 'get\n' },
];

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-check-export-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('checking an export against what is written', () => {
    it('passes in silence when the file holds the same bytes', async () => {
        const file = join(dir, 'shop.yaml');
        const { io, err, out } = testIo([]);

        await writeFile(file, 'one\n');

        expect(await checkExport(io, ONE, file)).toBe(EXIT_CODE.passed);
        expect(err.text()).toBe('');
        expect(out.text()).toBe('');
    });

    it('fails naming the file when one byte differs', async () => {
        const file = join(dir, 'shop.yaml');
        const { io, err } = testIo([]);

        await writeFile(file, 'onE\n');

        expect(await checkExport(io, ONE, file)).toBe(EXIT_CODE.failed);
        expect(err.text()).toBe(`${file} is not what the workspace exports now\n`);
    });

    it('compares bytes and nothing smoother: a line ending or a blank is a difference', async () => {
        const file = join(dir, 'shop.yaml');

        for (const text of ['one\r\n', 'one', 'one\n\n', ' one\n']) {
            await writeFile(file, text);

            expect(await checkExport(testIo([]).io, ONE, file), JSON.stringify(text)).toBe(
                EXIT_CODE.failed,
            );
        }
    });

    it('fails naming the file when it is not there, and says how it gets written', async () => {
        const file = join(dir, 'missing', 'shop.yaml');
        const { io, err } = testIo([]);

        expect(await checkExport(io, ONE, file)).toBe(EXIT_CODE.failed);
        expect(err.text()).toBe(
            `${file} is not there: the same command without --check writes it\n`,
        );
    });

    it('checks each file of a folder, and names only the ones that fell behind', async () => {
        const { io, err } = testIo([]);

        await mkdir(join(dir, 'a'), { recursive: true });
        await mkdir(join(dir, 'b'), { recursive: true });
        await writeFile(join(dir, 'a', 'list.yml'), 'list\n');
        await writeFile(join(dir, 'b', 'get.yml'), 'stale\n');

        expect(await checkExport(io, MANY, dir)).toBe(EXIT_CODE.failed);
        expect(err.text()).toBe(
            `${join(dir, 'b', 'get.yml')} is not what the workspace exports now\n`,
        );
    });

    it('passes when every file of a folder is the same', async () => {
        await mkdir(join(dir, 'a'), { recursive: true });
        await mkdir(join(dir, 'b'), { recursive: true });
        await writeFile(join(dir, 'a', 'list.yml'), 'list\n');
        await writeFile(join(dir, 'b', 'get.yml'), 'get\n');

        expect(await checkExport(testIo([]).io, MANY, dir)).toBe(EXIT_CODE.passed);
    });

    it('writes nothing: the file stays as it was, down to its modification time', async () => {
        const file = join(dir, 'shop.yaml');
        const past = new Date('2020-01-01T00:00:00Z');

        await writeFile(file, 'stale\n');
        await utimes(file, past, past);
        await checkExport(testIo([]).io, ONE, file);

        expect(await readFile(file, 'utf8')).toBe('stale\n');
        expect((await stat(file)).mtime).toEqual(past);
        await expect(stat(join(dir, 'a'))).rejects.toThrow();
    });
});
