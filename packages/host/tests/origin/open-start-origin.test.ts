import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LANGUAGE } from '@mandor/i18n';
import { listOrigins, readActiveOrigin, rememberOrigin, writeActiveOrigin } from '@mandor/store-fs';

import type { Logger } from '../../src/log/create-logger.js';
import { activeOrigin, setActiveOrigin } from '../../src/origin/active-origin.js';
import { openStartOrigin } from '../../src/origin/open-start-origin.js';
import { tellLostOrigin } from '../../src/origin/tell-lost-origin.js';
import {
    closeOriginRuntime,
    openingSettled,
    openSyncState,
} from '../../src/origin/origin-runtime.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

let base: string;
let userData: string;
let logged: string[];
let logger: Logger;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-local-'));
    userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
    logged = [];
    logger = {
        log: (_level, message) => logged.push(message),
        flush: () => Promise.resolve(),
    };

    process.env['MANDOR_DEFAULT_REPO_ROOT'] = join(base, 'container');
    process.env['GIT_CONFIG_GLOBAL'] = join(base, 'no-global-config');
    process.env['GIT_CONFIG_SYSTEM'] = join(base, 'no-system-config');
});

afterEach(async () => {
    // What the origin started as it opened may still run git in the folder about to go.
    await openingSettled();
    closeOriginRuntime();
    setActiveOrigin(null);
    delete process.env['MANDOR_DEFAULT_REPO_ROOT'];

    // Windows lets go of a watched folder a moment after its watcher is closed.
    const gone = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 };

    await rm(base, gone);
    await rm(userData, gone);
});

const SYNC = { kind: 'sync', repoFolder: 'request' } as const;

function start(): Promise<{ lost: boolean }> {
    return openStartOrigin(SYNC, userData, logger, DEFAULT_LANGUAGE);
}

/** A remote origin already listed, with its copy on this machine or without it. */
async function listTeam({ copied }: { copied: boolean }): Promise<void> {
    const root = join(base, 'team');

    if (copied) {
        await mkdir(root, { recursive: true });
    }

    await rememberOrigin(userData, {
        id: 'team',
        name: 'Team',
        kind: 'remote',
        url: 'https://127.0.0.1:9/org/team.git',
        root,
    });
}

describe('opening the origin the app starts in', () => {
    it('lays the local repo out, remembers it and follows it before any choice', async () => {
        await expect(start()).resolves.toEqual({ lost: false });

        const stored = await listOrigins(userData);

        expect(activeOrigin()).toMatchObject({ id: 'local', name: 'Local', kind: 'local' });
        expect(activeOrigin()?.root).toBe(join(base, 'container', 'request', 'local'));
        expect(stored.map((each) => each.id)).toContain('local');
        // The window keeps this origin as it is, so it is followed in full from the start.
        expect(openSyncState()).toEqual({ state: 'local-only', busy: false });
        expect(logged).toEqual([]);
    });

    it('follows the origin the app was left in, with Local registered beside it', async () => {
        await listTeam({ copied: true });
        await writeActiveOrigin(userData, 'team');

        await expect(start()).resolves.toEqual({ lost: false });

        expect(activeOrigin()?.id).toBe('team');
        expect((await listOrigins(userData)).map((each) => each.id)).toEqual(['local', 'team']);
    });

    it('starts in Local and says so when that origin is no longer listed', async () => {
        await writeActiveOrigin(userData, 'team');

        await expect(start()).resolves.toEqual({ lost: true });

        expect(activeOrigin()?.id).toBe('local');
    });

    it('starts in Local and says so when that origin has no copy here', async () => {
        await listTeam({ copied: false });
        await writeActiveOrigin(userData, 'team');

        await expect(start()).resolves.toEqual({ lost: true });

        expect(activeOrigin()?.id).toBe('local');
    });

    it('starts in Local and says so when the choice cannot be read', async () => {
        await writeFile(join(userData, 'active-origin.json'), '{', 'utf8');

        await expect(start()).resolves.toEqual({ lost: true });

        expect(activeOrigin()?.id).toBe('local');
    });

    it('logs the failure and starts with no origin when the repo cannot be laid out', async () => {
        await writeFile(join(base, 'container'), 'a file where the container should be', 'utf8');

        await expect(start()).resolves.toEqual({ lost: false });

        expect(activeOrigin()).toBeNull();
        expect(logged).toHaveLength(1);
        expect(logged[0]).toContain('could not be opened');
        expect(await readActiveOrigin(userData)).toBeNull();
    });
});

describe('telling the window it could not go back', () => {
    it('says so only when an origin was lost', () => {
        const raise = vi.fn();

        tellLostOrigin({ raise }, false);

        expect(raise).not.toHaveBeenCalled();

        tellLostOrigin({ raise }, true);

        expect(raise.mock.calls).toEqual([['origin-not-reopened', 'warning']]);
    });
});
