import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createResponses } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { missingResponses } from '../../src/request/missing-responses.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-missing-responses-'));
    await createResponses(root, 'payments', [{ name: 'Denied', status: '401' }]);
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

function called(...names: string[]) {
    return { examples: names.map(($ref) => ({ $ref })) };
}

describe('the shared responses a request calls', () => {
    it('are missing when the workspace has no file of theirs, and only then', async () => {
        const place = { root, workspaceId: 'payments' };

        await expect(missingResponses(called('Denied', 'Gone'), place)).resolves.toEqual([
            { at: '/examples/Gone', name: 'Gone' },
        ]);
    });

    it('are none when it calls none', async () => {
        const place = { root, workspaceId: 'payments' };

        await expect(
            missingResponses({ examples: [{ name: 'own', status: '200' }] }, place),
        ).resolves.toEqual([]);
    });
});
