import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { listPicked, type PickedFile } from '../../src/index.js';

const NEVER = new AbortController().signal;

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-listed-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function put(path: string, text = 'x'): Promise<void> {
    const file = join(dir, ...path.split('/'));

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, text, 'utf8');
}

function seen(files: readonly PickedFile[]) {
    return files.map(({ path, bytes, chosen }) => [path, bytes, chosen]);
}

describe('listing what the user picked', () => {
    it('names what a folder holds after the folder, with its size and where it is', async () => {
        await put('tienda/b.json', 'four');
        await put('tienda/A/uno.yml', 'añ');

        const listed = await listPicked([join(dir, 'tienda')], NEVER);

        expect(seen(listed)).toEqual([
            ['tienda/A/uno.yml', 3, false],
            ['tienda/b.json', 4, false],
        ]);
        expect(listed.map((file) => file.absolute)).toEqual([
            join(dir, 'tienda', 'A', 'uno.yml'),
            join(dir, 'tienda', 'b.json'),
        ]);
    });

    it('names a file picked by hand by its own name and marks it', async () => {
        await put('deep/down/a.json', 'four');

        const listed = await listPicked([join(dir, 'deep', 'down', 'a.json')], NEVER);

        expect(seen(listed)).toEqual([['a.json', 4, true]]);
    });

    it('leaves out what is never part of an import and follows no link', async () => {
        await put('api/a.json');
        await put('api/.git/config');
        await put('api/node_modules/lib/package.json');
        await put('outside/id_ed25519');
        // A junction on Windows needs no privilege; elsewhere the type is ignored and it is a link.
        await symlink(join(dir, 'outside'), join(dir, 'api', 'keys'), 'junction');

        const listed = await listPicked([join(dir, 'api')], NEVER);

        expect(listed.map((file) => file.path)).toEqual(['api/a.json']);
    });

    it('tells two picked folders of one name apart', async () => {
        await put('one/tienda/a.json');
        await put('two/tienda/a.json');

        const listed = await listPicked(
            [join(dir, 'two', 'tienda'), join(dir, 'one', 'tienda')],
            NEVER,
        );

        expect(listed.map((file) => [file.path, file.absolute])).toEqual([
            ['tienda (2)/a.json', join(dir, 'two', 'tienda', 'a.json')],
            ['tienda/a.json', join(dir, 'one', 'tienda', 'a.json')],
        ]);
    });

    it('lists what was picked twice once', async () => {
        await put('tienda/a.json');

        const listed = await listPicked([join(dir, 'tienda'), join(dir, 'tienda')], NEVER);

        expect(listed).toHaveLength(1);
    });

    it('answers for a folder it cannot open and goes on with the rest', async () => {
        await put('mix/a.json');
        await put('mix/locked/b.json');
        await put('mix/z.json');

        const listed = await listPicked([join(dir, 'mix')], NEVER, (folder) =>
            folder.endsWith('locked')
                ? Promise.reject(Object.assign(new Error('denied'), { code: 'EACCES' }))
                : readdir(folder, { withFileTypes: true }),
        );

        expect(seen(listed)).toEqual([
            ['mix/a.json', 1, false],
            ['mix/locked', 0, true],
            ['mix/z.json', 1, false],
        ]);
    });

    it('answers for a file that goes away while the folder is listed', async () => {
        await put('mix/a.json');
        await put('mix/z.json');

        const listed = await listPicked([join(dir, 'mix')], NEVER, async (folder) => {
            const entries = await readdir(folder, { withFileTypes: true });

            await rm(join(folder, 'a.json'));

            return entries;
        });

        expect(seen(listed)).toEqual([
            ['mix/a.json', 0, true],
            ['mix/z.json', 1, false],
        ]);
    });

    it('gives a whole drive a name, which its path does not have', async () => {
        await put('a.json');

        const listed = await listPicked([parse(dir).root], NEVER, () =>
            readdir(dir, { withFileTypes: true }),
        );

        // The letter on Windows; elsewhere the root has none to take.
        expect(listed.map((file) => file.path)).toHaveLength(1);
        expect(listed[0]?.path).toMatch(/^(?:root|[A-Z])\/a\.json$/u);
    });

    it('answers for a picked path that is gone', async () => {
        const listed = await listPicked([join(dir, 'gone.json')], NEVER);

        expect(seen(listed)).toEqual([['gone.json', 0, true]]);
    });

    it('stops when the person stops it', async () => {
        const stopped = new AbortController();

        stopped.abort(new Error('stopped'));
        await put('tienda/a.json');

        await expect(listPicked([join(dir, 'tienda')], stopped.signal)).rejects.toThrow('stopped');
    });
});
