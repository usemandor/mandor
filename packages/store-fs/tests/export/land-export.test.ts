import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ExportPathError } from '../../src/export/export-path-error.js';
import { landExport, type ExportPlace } from '../../src/export/land-export.js';

type Entry = { path: string; text: string };

const FILES: Entry[] = [
    { path: 'a.yml', text: 'one' },
    { path: 'folder/b.yml', text: 'two' },
    { path: 'folder/deep/c.yml', text: 'three' },
];

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-export-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function* given(files: readonly Entry[]): AsyncIterable<Entry> {
    for (const file of files) {
        yield await Promise.resolve(file);
    }
}

/** The files, with the export cut once `count` of them went out: the count may be the last one. */
async function* cutAfter(
    files: readonly Entry[],
    count: number,
    controller: AbortController,
): AsyncIterable<Entry> {
    for (const [index, file] of files.entries()) {
        if (index === count) {
            controller.abort();
        }

        yield await Promise.resolve(file);
    }

    if (count === files.length) {
        controller.abort();
    }
}

/** Every entry under a folder, as paths with forward slashes, folders ending in one. */
async function treeOf(folder: string): Promise<string[]> {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });

    return entries
        .map((entry) => {
            const path = relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/');

            return entry.isDirectory() ? `${path}/` : path;
        })
        .sort();
}

function never(): AbortSignal {
    return new AbortController().signal;
}

function into(name: string): ExportPlace {
    return { kind: 'folder', folder: root, name };
}

describe('an export of several files', () => {
    it('lands in its own folder inside the chosen one', async () => {
        const landed = await landExport(into('Pagos'), given(FILES), never());

        expect(landed).toBe(join(root, 'Pagos'));
        expect(await treeOf(root)).toEqual([
            'Pagos/',
            'Pagos/a.yml',
            'Pagos/folder/',
            'Pagos/folder/b.yml',
            'Pagos/folder/deep/',
            'Pagos/folder/deep/c.yml',
        ]);
        expect(await readFile(join(landed, 'folder', 'deep', 'c.yml'), 'utf8')).toBe('three');
    });

    it('does not repeat the one folder all its files hang from', async () => {
        const files = [
            { path: 'pagos/one.yml', text: '1' },
            { path: 'pagos/env/two.yml', text: '2' },
        ];

        await landExport(into('Pagos'), given(files), never());

        expect(await treeOf(root)).toEqual([
            'Pagos/',
            'Pagos/env/',
            'Pagos/env/two.yml',
            'Pagos/one.yml',
        ]);
    });

    it('numbers its folder when the name is taken, and leaves the other alone', async () => {
        await mkdir(join(root, 'Pagos'));
        await writeFile(join(root, 'Pagos', 'mine.txt'), 'keep');

        const landed = [
            await landExport(into('Pagos'), given(FILES), never()),
            await landExport(into('Pagos'), given(FILES), never()),
        ];

        expect(landed).toEqual([join(root, 'Pagos 2'), join(root, 'Pagos 3')]);
        expect(await readdir(join(root, 'Pagos'))).toEqual(['mine.txt']);
        expect(await readFile(join(root, 'Pagos', 'mine.txt'), 'utf8')).toBe('keep');
    });

    it('does not take an empty folder or a file of its name', async () => {
        await mkdir(join(root, 'Pagos'));
        await writeFile(join(root, 'Pagos 2'), 'a file');

        const landed = await landExport(into('Pagos'), given(FILES), never());

        expect(landed).toBe(join(root, 'Pagos 3'));
        expect(await readdir(join(root, 'Pagos'))).toEqual([]);
        expect(await readFile(join(root, 'Pagos 2'), 'utf8')).toBe('a file');
    });

    it('asks for the name when it renames, not when it starts', async () => {
        async function* late(): AsyncIterable<Entry> {
            yield* given(FILES);
            await mkdir(join(root, 'Pagos'));
        }

        expect(await landExport(into('Pagos'), late(), never())).toBe(join(root, 'Pagos 2'));
    });

    it.each([0, 1, FILES.length])('leaves nothing when it is cut at %i', async (count) => {
        await writeFile(join(root, 'mine.txt'), 'keep');

        for (let attempt = 0; attempt < 3; attempt += 1) {
            const controller = new AbortController();
            const landing = landExport(
                into('Pagos'),
                cutAfter(FILES, count, controller),
                controller.signal,
            );

            await expect(landing).rejects.toMatchObject({ name: 'AbortError' });
        }

        expect(await treeOf(root)).toEqual(['mine.txt']);
    });

    it('leaves nothing when a file cannot be written', async () => {
        const files = [
            { path: 'a', text: 'a file' },
            { path: 'a/b.yml', text: 'under a file' },
        ];

        await expect(landExport(into('Pagos'), given(files), never())).rejects.toThrow();

        expect(await treeOf(root)).toEqual([]);
    });

    it('leaves nothing when building the next file fails', async () => {
        async function* broken(): AsyncIterable<Entry> {
            yield* given(FILES);

            throw new Error('a document that does not build');
        }

        await expect(landExport(into('Pagos'), broken(), never())).rejects.toThrow(
            'does not build',
        );

        expect(await treeOf(root)).toEqual([]);
    });

    it('does not write one path over another', async () => {
        const files = [
            { path: 'a.yml', text: 'first' },
            { path: 'a.yml', text: 'second' },
        ];

        await expect(landExport(into('Pagos'), given(files), never())).rejects.toMatchObject({
            code: 'EEXIST',
        });
    });

    it.each(['../out.yml', 'a/../../out.yml', '/etc/out.yml', 'C:\\out.yml', 'a\\..\\..\\b', ''])(
        'refuses the document path %j',
        async (path) => {
            const chosen = join(root, 'chosen');

            await mkdir(chosen);

            const landing = landExport(
                { kind: 'folder', folder: chosen, name: 'Pagos' },
                given([{ path, text: 'x' }]),
                never(),
            );

            await expect(landing).rejects.toBeInstanceOf(ExportPathError);
            expect(await treeOf(root)).toEqual(['chosen/']);
        },
    );

    it.each(['..', '.', 'a/b', 'a\\b', ''])('refuses the folder name %j', async (name) => {
        await expect(landExport(into(name), given(FILES), never())).rejects.toBeInstanceOf(
            ExportPathError,
        );

        expect(await treeOf(root)).toEqual([]);
    });

    it('answers the code of a destination that is not there', async () => {
        const place: ExportPlace = { kind: 'folder', folder: join(root, 'gone'), name: 'Pagos' };

        await expect(landExport(place, given(FILES), never())).rejects.toMatchObject({
            code: 'ENOENT',
        });
    });

    it('writes thousands of files', async () => {
        const files = Array.from({ length: 3000 }, (_, index) => ({
            path: `requests/${String(index)}.yml`,
            text: String(index),
        }));

        const landed = await landExport(into('Pagos'), given(files), never());

        expect(await readdir(landed)).toHaveLength(3000);
    });
});

describe('an export of one file', () => {
    it('lands on the path asked, replacing what was there', async () => {
        const path = join(root, 'api.yaml');

        await writeFile(path, 'before');

        const landed = await landExport(
            { kind: 'file', path },
            given([{ path: 'x.yaml', text: 'after' }]),
            never(),
        );

        expect(landed).toBe(path);
        expect(await readFile(path, 'utf8')).toBe('after');
        expect(await treeOf(root)).toEqual(['api.yaml']);
    });

    it('takes a name as long as the disk allows', async () => {
        const path = join(root, `${'a'.repeat(250)}.yaml`);

        await landExport({ kind: 'file', path }, given([{ path: 'x', text: 'y' }]), never());

        expect(await readFile(path, 'utf8')).toBe('y');
    });

    it('leaves what was there when it is cut before the rename', async () => {
        const path = join(root, 'api.yaml');
        const controller = new AbortController();

        await writeFile(path, 'before');

        const landing = landExport(
            { kind: 'file', path },
            cutAfter([{ path: 'x', text: 'after' }], 1, controller),
            controller.signal,
        );

        await expect(landing).rejects.toMatchObject({ name: 'AbortError' });
        expect(await readFile(path, 'utf8')).toBe('before');
        expect(await treeOf(root)).toEqual(['api.yaml']);
    });

    it('leaves what was there when there is no file or more than one', async () => {
        const path = join(root, 'api.yaml');

        await writeFile(path, 'before');

        await expect(landExport({ kind: 'file', path }, given([]), never())).rejects.toThrow();
        await expect(landExport({ kind: 'file', path }, given(FILES), never())).rejects.toThrow();

        expect(await readFile(path, 'utf8')).toBe('before');
        expect(await treeOf(root)).toEqual(['api.yaml']);
    });
});
