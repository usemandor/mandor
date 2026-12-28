import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

import { forgetSessionSecrets, rememberSessionSecrets } from '@mandor/runner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { targetsOf, writeExport } from '../../../src/export/write-export.js';
import { testIo } from '../support/test-io.js';

let dir: string;

const ONE = [{ path: 'shop.yaml', text: 'one\n' }];
const MANY = [
    { path: 'a/list.yml', text: 'list\n' },
    { path: 'b/get.yml', text: 'get\n' },
];

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-write-export-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('where an export goes', () => {
    it('is stdout when --out is not written, or is a dash, and stderr stays quiet', async () => {
        for (const out of [null, '-']) {
            const { io, out: stdout, err } = testIo([]);

            await writeExport(io, ONE, 'openapi', out);

            expect(stdout.text()).toBe('one\n');
            expect(err.text()).toBe('');
        }
    });

    it('is refused on stdout when the format writes several files', async () => {
        const { io, out } = testIo([]);

        await expect(writeExport(io, MANY, 'bruno', null)).rejects.toThrow(
            'bruno writes 2 files: name a folder with --out.',
        );
        await expect(writeExport(io, MANY, 'bruno', null)).rejects.toBeInstanceOf(UsageError);
        expect(out.text()).toBe('');
    });

    it('is the file --out names, its folders made, and stderr says where', async () => {
        const { io, out, err } = testIo([]);
        const file = join(dir, 'contracts', 'shop.yaml');

        await writeExport(io, ONE, 'openapi', file);

        expect(await readFile(file, 'utf8')).toBe('one\n');
        expect(out.text()).toBe('');
        expect(err.text()).toBe(`Wrote ${file}\n`);
    });

    it('leaves a secret of the session out of the file, whatever put it in the text', async () => {
        const file = join(dir, 'leak.yaml');

        rememberSessionSecrets(['tok_export_secret_value']);

        try {
            await writeExport(
                testIo([]).io,
                [{ path: 'x', text: 'key: tok_export_secret_value\n' }],
                'mandor',
                file,
            );
        } finally {
            forgetSessionSecrets();
        }

        expect(await readFile(file, 'utf8')).toBe('key: [redacted]\n');
    });

    it('is a file of its own in the folder --out names when it is there', async () => {
        const { io, err } = testIo([]);

        await mkdir(join(dir, 'dist'));
        await writeExport(io, ONE, 'openapi', join(dir, 'dist'));

        expect(await readFile(join(dir, 'dist', 'shop.yaml'), 'utf8')).toBe('one\n');
        expect(err.text()).toBe(`Wrote ${join(dir, 'dist', 'shop.yaml')}\n`);
    });

    it('is a folder when the format writes several files, one line told for each', async () => {
        const { io, err } = testIo([]);

        await writeExport(io, MANY, 'bruno', join(dir, 'collection'));

        expect(await readFile(join(dir, 'collection', 'a', 'list.yml'), 'utf8')).toBe('list\n');
        expect(await readFile(join(dir, 'collection', 'b', 'get.yml'), 'utf8')).toBe('get\n');
        expect(err.text().split('\n').filter(Boolean)).toHaveLength(2);
    });

    it('is refused when the place cannot take the file, and the path is what is told', async () => {
        const { io } = testIo([]);
        const file = join(dir, 'file');
        const under = join(file, 'shop.yaml');

        await writeFile(file, 'in the way');

        await expect(writeExport(io, ONE, 'openapi', under)).rejects.toThrow(
            `export cannot write "${under}".`,
        );
        await expect(writeExport(io, ONE, 'openapi', under)).rejects.toBeInstanceOf(UsageError);
    });
});

describe('the paths an export writes', () => {
    it('are the file itself, or each file under the folder', async () => {
        expect(await targetsOf(ONE, join(dir, 'new.yaml'))).toEqual([
            { path: join(dir, 'new.yaml'), text: 'one\n' },
        ]);
        expect(await targetsOf(MANY, join(dir, 'out'))).toEqual([
            { path: join(dir, 'out', 'a', 'list.yml'), text: 'list\n' },
            { path: join(dir, 'out', 'b', 'get.yml'), text: 'get\n' },
        ]);
    });

    it('are under the folder --out names with a trailing separator, even before it exists', async () => {
        expect(await targetsOf(ONE, `${join(dir, 'contracts')}/`)).toEqual([
            { path: join(dir, 'contracts', 'shop.yaml'), text: 'one\n' },
        ]);
        expect(await targetsOf(ONE, `${join(dir, 'contracts')}${sep}`)).toEqual([
            { path: join(dir, 'contracts', 'shop.yaml'), text: 'one\n' },
        ]);
    });
});
