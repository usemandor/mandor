import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeStagedFile } from '../../src/disk/atomic-write.js';
import { atomicWrite, isWriteTemporary } from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('writing a file atomically', () => {
    it('creates the destination with the given contents', async () => {
        const path = join(root, 'mandor.yaml');

        await atomicWrite(path, 'name: Mi repo\n');

        expect(await readFile(path, 'utf8')).toBe('name: Mi repo\n');
    });

    it('replaces an existing file without leaving a temporary behind', async () => {
        const path = join(root, 'mandor.yaml');

        await writeFile(path, 'name: Viejo\n', 'utf8');
        await atomicWrite(path, 'name: Nuevo\n');

        expect(await readFile(path, 'utf8')).toBe('name: Nuevo\n');
        expect(await readdir(root)).toEqual(['mandor.yaml']);
    });

    /** The temporary does not repeat the name: a name at the ceiling still has room for it. */
    it('writes a file whose name takes all 255 bytes', async () => {
        const path = join(root, `${'a'.repeat(250)}.yaml`);

        await atomicWrite(path, 'name: Largo\n');

        expect(await readFile(path, 'utf8')).toBe('name: Largo\n');
        expect(await readdir(root)).toEqual([`${'a'.repeat(250)}.yaml`]);
    });

    /** A failed write must not leave a half file for the next reader to find. */
    it('removes the temporary and rejects when the destination cannot be replaced', async () => {
        const path = join(root, 'workspaces');

        await mkdir(path);

        await expect(atomicWrite(path, 'name: Nuevo\n')).rejects.toThrow();
        expect(await readdir(root)).toEqual(['workspaces']);
    });

    /** Two saves of one file in flight at once: each must land whole, never the other's half. */
    it('lets writes of the same file overlap and leaves one of them whole', async () => {
        const path = join(root, 'origins.json');
        const contents = Array.from(
            { length: 12 },
            (_, index) => `${'x'.repeat(4096)}${String(index)}`,
        );

        await Promise.all(contents.map((text) => atomicWrite(path, text)));

        expect(contents).toContain(await readFile(path, 'utf8'));
        expect(await readdir(root)).toEqual(['origins.json']);
    });
});

describe('a file of a staged tree', () => {
    it('is written where nothing was, and refuses to write over what is there', async () => {
        const path = join(root, 'a.json');

        await writeStagedFile(path, '{}', false);

        await expect(writeStagedFile(path, '[]', true)).rejects.toMatchObject({ code: 'EEXIST' });
        await expect(readFile(path, 'utf8')).resolves.toBe('{}');
    });
});

describe('the temporary of a write', () => {
    it('is told apart by the name a write gives it', () => {
        const temporary =
            'workspaces/pagos/workspace.yaml.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp';

        expect(isWriteTemporary(temporary)).toBe(true);
    });

    it('knows the temporary that sits beside its file under a name of its own', () => {
        expect(isWriteTemporary('workspaces/pagos/.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp')).toBe(
            true,
        );
    });

    it('leaves alone a file of a person that only ends like one', () => {
        expect(isWriteTemporary('notes.tmp')).toBe(false);
        expect(isWriteTemporary('workspaces/pagos/workspace.yaml')).toBe(false);
        expect(isWriteTemporary('draft.backup.tmp')).toBe(false);
    });
});

/** The one guard that keeps a crash from truncating a file the user cannot get back. */
describe('the package as a whole', () => {
    it('writes to disk only through the atomic path', async () => {
        const src = new URL('../../src/', import.meta.url);
        const files = await readdir(src, { recursive: true, withFileTypes: true });
        const offenders: string[] = [];

        for (const file of files) {
            await collectDirectWriters(file, offenders);
        }

        expect(offenders).toEqual([]);
    });
});

async function collectDirectWriters(
    file: { name: string; parentPath: string; isFile: () => boolean },
    offenders: string[],
): Promise<void> {
    if (!file.isFile() || file.name === 'atomic-write.ts') {
        return;
    }

    const source = await readFile(join(file.parentPath, file.name), 'utf8');

    if (source.includes('writeFile')) {
        offenders.push(file.name);
    }
}
