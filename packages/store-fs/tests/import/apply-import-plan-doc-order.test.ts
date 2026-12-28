// The order of the docs an import adds: written once per level when all of them are on disk.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportPlan } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { applyImportPlan } from '../../src/import/apply-import-plan.js';
import { createDocFolder, createWorkspace, docsDir, writeRepoTree } from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-apply-doc-order-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const identity = { kind: 'openapi', sourceId: 'abc' } as const;

function doc(route: string, title: string, folder: string[] = []): ImportPlan['entries'][number] {
    return {
        class: 'add',
        place: 'doc',
        route,
        name: title,
        selected: true,
        resource: {
            place: 'doc',
            itemKind: null,
            route,
            name: title,
            fields: { text: `---\ntitle: ${title}\n---\n`, folder },
            origin: identity,
            degradations: [],
        },
    };
}

function levelFile(path: string): Promise<string> {
    return readFile(join(docsDir(root, 'pasarela'), path), 'utf8');
}

describe('the order of the docs a plan adds', () => {
    it('is the one of the document, in a level nobody had ordered', async () => {
        await applyImportPlan(root, 'pasarela', {
            identity,
            entries: [doc('z.md', 'Zeta'), doc('a.md', 'Alfa')],
        });

        expect(await levelFile('docs.yaml')).toBe('order:\n  - z.md\n  - a.md\n');
    });

    it('goes behind the saved order of a level, folders it makes among them', async () => {
        await createDocFolder(root, 'pasarela', '', { id: 'guias', name: 'Guías' });
        await writeFile(join(docsDir(root, 'pasarela'), 'docs.yaml'), 'order:\n  - guias\n');

        await applyImportPlan(root, 'pasarela', {
            identity,
            entries: [doc('z.md', 'Zeta'), doc('uno.md', 'Uno', ['Dos']), doc('a.md', 'Alfa')],
        });

        expect(await levelFile('docs.yaml')).toMatch(
            /^order:\n {2}- guias\n {2}- z\.md\n {2}- [0-9a-z]+\n {2}- a\.md\n$/u,
        );
    });
});
