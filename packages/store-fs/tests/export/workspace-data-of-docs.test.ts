import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createDoc } from '../../src/doc/create-doc.js';
import { createDocFolder } from '../../src/doc/create-doc-folder.js';
import { orderDocLevel } from '../../src/doc/doc-order.js';
import { writeDoc } from '../../src/doc/write-doc.js';
import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { writeGlobals } from '../../src/globals/write-globals.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { WHOLE } from './support/ask.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-docs-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the docs and variables of a workspace as the codec receives them', () => {
    it('reads them in their order, each with the titles of the folders it is in', async () => {
        await createDocFolder(dir, 'tienda', '', { id: 'guias', name: 'Guías' });
        await createDoc(dir, 'tienda', { name: 'alta.md', title: 'Alta', folder: 'guias' });
        await createDoc(dir, 'tienda', { name: 'inicio.md', title: 'Inicio' });
        await orderDocLevel(dir, 'tienda', '', ['inicio.md', 'guias']);

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.docs.map(({ name, folder }) => ({ name, folder }))).toEqual([
            { name: 'inicio.md', folder: undefined },
            { name: 'alta.md', folder: ['Guías'] },
        ]);
    });

    it('reads each doc by its file, its title, the text exactly as it sits on disk and its body', async () => {
        const guia = '---\ntitle: Guía de uso\n---\n# Guía\n\nPrimero, el token.\n';

        await writeDoc(dir, 'tienda', 'k3m9x2q7a4bd.md', guia);
        await writeDoc(dir, 'tienda', 'alta.md', 'Alta de clientes\n');

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.docs).toEqual([
            {
                name: 'alta.md',
                title: 'alta',
                text: 'Alta de clientes\n',
                body: 'Alta de clientes\n',
            },
            {
                name: 'k3m9x2q7a4bd.md',
                title: 'Guía de uso',
                text: guia,
                body: '# Guía\n\nPrimero, el token.\n',
            },
        ]);
    });

    it('has no docs for a workspace that never wrote one', async () => {
        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.docs).toEqual([]);
    });

    it('reads the globals of the origin, a secret without its value', async () => {
        const variable = {
            name: 'baseUrl',
            value: 'https://api.test',
            enabled: true,
            secret: false,
        };

        const token = { name: 'token', value: 's3cr3t', enabled: true, secret: true };

        await writeGlobals(dir, { variables: [variable, token] });

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.globals).toEqual([variable, { ...token, value: '' }]);
    });

    it('has no globals for an origin that never saved them', async () => {
        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.globals).toEqual([]);
    });
});
