import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { resolveTemplates } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    type EnvironmentPlace,
    environmentScope,
    variableScopeOf,
} from '../../src/environment/environment-scope.js';

let root: string;
let place: EnvironmentPlace;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-send-values-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    place = { root, repo: 'repo-1', readSecret: () => Promise.resolve(null) };
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the dynamic values of a send', () => {
    it('are the same for every scope made of it, and others on the next send', async () => {
        const send = await environmentScope(place, 'payments', null, null);
        const other = await environmentScope(place, 'payments', null, null);
        const written = { x: '{{$uuid}} {{$randomEmail}}' };
        const first = resolveTemplates(written, variableScopeOf(send)).values;

        expect(resolveTemplates(written, variableScopeOf(send, {})).values).toEqual(first);
        expect(resolveTemplates(written, variableScopeOf(other)).values).not.toEqual(first);
    });
});
