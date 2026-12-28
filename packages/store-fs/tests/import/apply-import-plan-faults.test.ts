import { rmSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    applyImportPlan,
    createCollection,
    createWorkspace,
    readItem,
    writeRepoTree,
} from '../../src/index.js';
import { adding, item, of } from './shop-import.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-apply-faults-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    await createCollection(root, 'shop', { id: 'api', name: 'API' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('an entry the disk does not take', () => {
    it('fails when its collection cannot list it, and the broken file is not touched', async () => {
        const file = join(root, 'workspaces', 'shop', 'collections', 'api', 'collection.yaml');

        await writeFile(file, ': [', 'utf8');

        const answers = await applyImportPlan(root, 'shop', adding(item('api/a', 'https://a')));

        expect(answers).toMatchObject([{ route: 'api/a', ok: false }]);
        expect(await readFile(file, 'utf8')).toBe(': [');
    });

    it('is not written when a value it holds could not be kept safe, and the rest are', async () => {
        const plan = adding(item('api/a', 'https://a'), item('api/b', 'https://b'));
        const answers = await applyImportPlan(root, 'shop', plan, {
            keep: ({ route }) =>
                route === 'api/a' ? Promise.reject(new Error('no keychain')) : Promise.resolve(),
        });

        expect(answers).toMatchObject([
            { route: 'api/a', ok: false, reason: 'Error: no keychain' },
            { route: 'api/b', ok: true },
        ]);
        await expect(readItem(root, 'shop', 'api/a')).rejects.toThrow();
        expect((await readItem(root, 'shop', 'api/b')).body['url']).toBe('https://b');
    });

    it('answers with the code of the disk, which says what the person can do', async () => {
        await writeFile(join(root, 'workspaces', 'shop', 'docs'), '', 'utf8');

        const doc = of({ place: 'doc', route: 'a.md', name: 'a', fields: { text: '# A' } }, 'x');
        const [answer] = await applyImportPlan(root, 'shop', adding(doc));

        expect(answer?.ok).toBe(false);
        expect(answer?.code).toMatch(/^E[A-Z]+$/u);
    });

    it('answers for the notes when their order cannot be written, and does not throw', async () => {
        const docs = join(root, 'workspaces', 'shop', 'docs');
        const note = (route: string) =>
            of({ place: 'doc', route, name: route, fields: { text: '# A' } }, 'x');
        let left = 2;

        // The folder of docs turns into a file once both are written and before they are ordered.
        const answers = await applyImportPlan(root, 'shop', adding(note('a.md'), note('b.md')), {
            wrote: () => {
                left -= 1;

                if (left === 0) {
                    rmSync(docs, { recursive: true, maxRetries: 10, force: true });
                    writeFileSync(docs, '');
                }
            },
        });

        expect(answers).toMatchObject([
            { route: 'a.md', ok: false, code: 'ENOTDIR' },
            { route: 'b.md', ok: false, code: 'ENOTDIR' },
        ]);
    });
});
