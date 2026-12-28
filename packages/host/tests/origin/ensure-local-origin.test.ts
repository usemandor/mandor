import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { listOrigins, readActiveOrigin } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ensureLocalOrigin } from '../../src/origin/ensure-local-origin.js';

let base: string;
let userData: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-local-'));
    userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
    process.env['MANDOR_DEFAULT_REPO_ROOT'] = base;
    process.env['GIT_CONFIG_GLOBAL'] = join(base, 'no-global-config');
    process.env['GIT_CONFIG_SYSTEM'] = join(base, 'no-system-config');
});

afterEach(async () => {
    delete process.env['MANDOR_DEFAULT_REPO_ROOT'];

    await rm(base, { recursive: true, maxRetries: 10, force: true });
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

const APP = { kind: 'async', repoFolder: 'realtime' } as const;

async function textOf(root: string, path: string): Promise<string> {
    return readFile(join(root, path), 'utf8');
}

describe('the origin every app has from its first start', () => {
    it('keeps the folder of its app and names its work in the language spoken then', async () => {
        const local = await ensureLocalOrigin(APP, userData, 'es');

        expect(local).toMatchObject({ id: 'local', name: 'Local', kind: 'local' });
        expect(local.root).toBe(join(base, 'realtime', 'local'));
        expect(await textOf(local.root, 'mandor.yaml')).toContain('name: Mandor');
        expect(await listOrigins(userData)).toEqual([local]);
        // Registering it is not choosing it.
        expect(await readActiveOrigin(userData)).toBeNull();
    });

    it('reads what an earlier start wrote, whatever language speaks now', async () => {
        const first = await ensureLocalOrigin(APP, userData, 'es');
        const manifest = await textOf(first.root, 'mandor.yaml');

        const second = await ensureLocalOrigin(APP, userData, 'en');

        expect(second).toEqual(first);
        expect(await textOf(second.root, 'mandor.yaml')).toBe(manifest);
        expect(await listOrigins(userData)).toHaveLength(1);
    });
});
