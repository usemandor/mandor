import { mkdtemp, rm, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fingerprintOf } from '@mandor/interop-core';

import { createWorkspace, writeRepoTree, writeDoc } from '../../src/index.js';
import { MAX_FILE_BYTES } from '../../src/disk/read-file-text.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-existing-docs-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the docs existingResourcesOf sees', () => {
    it('lists each note by the name of its file, with no origin: a person wrote it', async () => {
        await writeDoc(root, 'pasarela', 'guia.md', '# Guía');
        await writeDoc(root, 'pasarela', 'alta.md', '# Alta');

        const docs = (await existingResourcesOf(root, 'pasarela')).filter(
            (resource) => resource.place === 'doc',
        );

        expect(docs).toEqual([
            {
                place: 'doc',
                route: 'alta.md',
                name: 'alta',
                fingerprint: fingerprintOf({ text: '# Alta' }),
            },
            {
                place: 'doc',
                route: 'guia.md',
                name: 'guia',
                fingerprint: fingerprintOf({ text: '# Guía' }),
            },
        ]);
    });

    it('gives no hash to one it cannot read, so it never passes for the same', async () => {
        await writeDoc(root, 'pasarela', 'enorme.md', '# Enorme');
        await truncate(
            join(root, 'workspaces', 'pasarela', 'docs', 'enorme.md'),
            MAX_FILE_BYTES + 1,
        );

        const seen = await existingResourcesOf(root, 'pasarela');

        expect(seen.find((resource) => resource.route === 'enorme.md')).toEqual({
            place: 'doc',
            route: 'enorme.md',
            name: '',
            fingerprint: undefined,
        });
    });
});
