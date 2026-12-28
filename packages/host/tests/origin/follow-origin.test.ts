import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { StoredOrigin } from '@mandor/store-fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Logger } from '../../src/log/create-logger.js';
import { activeOrigin, setActiveOrigin } from '../../src/origin/active-origin.js';
import { followOrigin } from '../../src/origin/follow-origin.js';
import type * as Runtime from '../../src/origin/origin-runtime.js';

const opened = vi.hoisted(() => vi.fn<typeof Runtime.openOriginRuntime>());

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

vi.mock('../../src/origin/origin-runtime.js', async (importOriginal) => ({
    ...(await importOriginal<typeof Runtime>()),
    openOriginRuntime: opened,
}));

const logger: Logger = { log: () => undefined, flush: () => Promise.resolve() };

afterEach(() => {
    setActiveOrigin(null);
});

describe('following an origin', () => {
    it('makes it the active one and hands the runtime how to reach its remote, asked late', async () => {
        const userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
        const origin: StoredOrigin = {
            id: 'team',
            name: 'Team',
            kind: 'remote',
            url: 'https://127.0.0.1:9/org/team.git',
            root: join(userData, 'team'),
        };

        followOrigin(userData, logger, origin);

        const [runtime, , sync] = opened.mock.calls[0] ?? [];

        expect(activeOrigin()).toEqual(origin);
        expect(runtime).toMatchObject({ id: 'team', root: origin.root, userDataDir: userData });
        expect(sync).toMatchObject({ name: 'Team', kind: 'remote' });
        await expect(sync?.access()).resolves.toEqual({ url: origin.url });
        await rm(userData, { recursive: true, maxRetries: 10, force: true });
    });
});
