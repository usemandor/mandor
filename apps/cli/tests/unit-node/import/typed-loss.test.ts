import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportPlan } from '@mandor/interop-core';
import { createWorkspace } from '@mandor/schema';
import { globalsFile, writeGlobals, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { assertNothingTypedIsLost } from '../../../src/import/typed-loss.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-typed-loss-'));
    await writeRepoTree(root, 'Repo');
    await writeGlobals(root, {
        variables: [{ name: 'token', value: '', secret: true, enabled: true }],
    });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function found() {
    return {
        workspace: createWorkspace({ id: 'w', name: 'W', kind: 'sync' }),
        repo: { origin: root, id: root, root, commits: false },
    };
}

function planOfGlobals(selected: boolean): ImportPlan {
    const entry = { class: 'add', place: 'globals', route: 'globals', name: 'Globals' } as const;

    return { identity: null, entries: [{ ...entry, resource: null, selected }] };
}

/** As a person with an editor would: the value is in the file and nowhere else. */
async function typeSecret(): Promise<void> {
    const text = await readFile(globalsFile(root), 'utf8');

    await writeFile(globalsFile(root), text.replace(/(value: )[^\n]*/, '$1typed-by-hand'));
}

describe('what an import would blank in a file', () => {
    it('refuses to write over a secret typed by hand, without quoting it', async () => {
        await typeSecret();

        const refused = assertNothingTypedIsLost(found(), planOfGlobals(true));

        await expect(refused).rejects.toThrow('"token"');
        await expect(refused).rejects.not.toThrow('typed-by-hand');
    });

    it('lets in what is left out, and a file with nothing typed', async () => {
        await expect(
            assertNothingTypedIsLost(found(), planOfGlobals(true)),
        ).resolves.toBeUndefined();
        await typeSecret();
        await expect(
            assertNothingTypedIsLost(found(), planOfGlobals(false)),
        ).resolves.toBeUndefined();
    });
});
