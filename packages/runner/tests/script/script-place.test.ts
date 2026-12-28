import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { scriptPlaceOf } from '../../src/script/script-place.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-script-place-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({ id: 'qa', name: 'QA', variables: [] }),
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function placed(environmentId: string | null) {
    const place = { root, repo: 'demo', readSecret: () => Promise.resolve(null) };

    return scriptPlaceOf(place, { workspaceId: 'payments', environmentId });
}

describe('scriptPlaceOf', () => {
    it('places the values of the scripts by the origin, the workspace and the environment', async () => {
        await expect(placed('qa')).resolves.toEqual({
            origin: 'demo',
            workspaceId: 'payments',
            environmentId: 'qa',
        });
        await expect(placed(null)).resolves.toMatchObject({ environmentId: null });
    });

    /** With none chosen the default rules what is sent: what a script set there is its own too. */
    it('places a send that chose no environment in the default of the workspace', async () => {
        const file = join(root, 'workspaces', 'payments', 'workspace.yaml');

        await writeFile(file, `${await readFile(file, 'utf8')}defaultEnvironment: qa\n`, 'utf8');

        await expect(placed(null)).resolves.toMatchObject({ environmentId: 'qa' });
    });
});
