import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    environmentScope,
    type EnvironmentPlace,
} from '../../src/environment/environment-scope.js';

let root: string;
let place: EnvironmentPlace;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-env-kept-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'staging',
            name: 'Staging',
            variables: [{ name: 'host', value: 'api.test', enabled: true, secret: false }],
        }),
    );
    place = { root, repo: 'repo-1', readSecret: () => Promise.resolve(null) };
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the files a resolution asks for again and again', () => {
    /** Every message a socket sends asks: the analysis of an unchanged file is not paid again. */
    it('are analysed again only when their text changed, whatever their date and size', async () => {
        const file = join(root, 'workspaces', 'payments', 'environments', 'staging.yaml');
        const first = await environmentScope(place, 'payments', 'staging', null);
        const again = await environmentScope(place, 'payments', 'staging', null);

        expect(again.environment).toBe(first.environment);

        const { atime, mtime } = await stat(file);

        await writeFile(file, (await readFile(file, 'utf8')).replace('api.test', 'api.next'));
        await utimes(file, atime, mtime);

        const changed = await environmentScope(place, 'payments', 'staging', null);

        expect(changed.values).toEqual({ host: 'api.next' });
    });
});
