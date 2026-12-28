import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { docsDir, listDocs, readDoc } from '../../src/index.js';
import {
    freshWorkspace,
    read,
    repo,
    titled,
    tree,
    twoDocsAndAFolder,
    WORKSPACE,
    write,
} from './docs-fixture.js';

freshWorkspace();

describe('the tree of the docs of a workspace', () => {
    it('reads a flat workspace as it always did, by title, and writes nothing', async () => {
        await write('b.md', titled('Beta'));
        await write('a.md', titled('Zeta'));

        expect(await tree()).toEqual(['Beta', 'Zeta']);
        await expect(read('docs.yaml')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('mixes folders and docs by title when nobody ordered them', async () => {
        await twoDocsAndAFolder();

        expect(await tree()).toEqual(['Alfa', ['Guías', 'Uno'], 'Zeta']);
        await expect(read('docs.yaml')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('lists the docs depth first, in the order the tree reads', async () => {
        await twoDocsAndAFolder();

        expect((await listDocs(repo.root, WORKSPACE)).map((doc) => doc.title)).toEqual([
            'Alfa',
            'Uno',
            'Zeta',
        ]);
    });

    it('keeps the saved order and sends what it does not name to the end', async () => {
        await twoDocsAndAFolder();
        await write('docs.yaml', 'order:\n  - zeta.md\n  - guias\n  - gone.md\n');

        expect(await tree()).toEqual(['Zeta', ['Guías', 'Uno'], 'Alfa']);
    });

    it('calls a folder made by hand like its directory', async () => {
        await write('notas/a.md', titled('A'));

        expect(await tree()).toEqual([['notas', 'A']]);
    });

    it('shows one of two files that share a name, the first it reads', async () => {
        await write('a.md', titled('Arriba'));
        await write('notas/a.md', titled('Dentro'));

        expect((await listDocs(repo.root, WORKSPACE)).map((doc) => doc.name)).toEqual(['a.md']);
    });

    it('does not follow a link to a folder of somewhere else', async () => {
        const outside = await mkdtemp(join(tmpdir(), 'mandor-outside-'));

        await writeFile(join(outside, 'secreto.md'), titled('Secreto'), 'utf8');
        await mkdir(docsDir(repo.root, WORKSPACE), { recursive: true });
        await symlink(outside, join(docsDir(repo.root, WORKSPACE), 'fuera'), 'junction');

        expect(await tree()).toEqual([]);
        await expect(readDoc(repo.root, WORKSPACE, 'secreto.md')).rejects.toThrow();

        await rm(outside, { recursive: true, maxRetries: 10, force: true });
    });
});
