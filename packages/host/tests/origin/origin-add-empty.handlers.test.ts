import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { initRepo as initGitRepo } from '@mandor/git';
import { CHANNELS, type OpenedOrigin, type Result } from '@mandor/ipc';
import { createOrigin, type Origin } from '@mandor/schema';
import { everyTurnOver, rememberOrigin, writeGlobals } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindRuntimeWindow } from '../../src/origin/origin-runtime.js';
import { reshapeRepo } from '../../src/repo/reshape-repo.js';
import { dirtyFiles, lastFiles, lastSubject } from '../support/repo-history.js';
import {
    localOriginRepo,
    setupOriginHandlers,
    teardownOriginHandlers,
    type OriginHandlersFixture,
} from './origin-handlers-fixture.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const localRepo = localOriginRepo();

let fixture: OriginHandlersFixture;

beforeEach(async () => {
    fixture = await setupOriginHandlers(localRepo);
});

afterEach(async () => {
    await teardownOriginHandlers(fixture);
});

function add(payload: unknown): Promise<Result<Origin>> {
    return fixture.ipc.call(CHANNELS.originAdd, payload) as Promise<Result<Origin>>;
}

function empty(payload: unknown): Promise<Result<object>> {
    return fixture.ipc.call(CHANNELS.originEmpty, payload) as Promise<Result<object>>;
}

function list(): Promise<Result<Origin[]>> {
    return fixture.ipc.call(CHANNELS.originList) as Promise<Result<Origin[]>>;
}

function switchTo(payload: unknown): Promise<Result<OpenedOrigin>> {
    return fixture.ipc.call(CHANNELS.originSwitch, payload) as Promise<Result<OpenedOrigin>>;
}

describe('adding an origin from the renderer', () => {
    it('stores an origin whose url answers', async () => {
        const remote = join(fixture.base, 'answerable.git');

        await mkdir(remote);
        await initGitRepo(remote);

        const answer = await add({ name: 'Team', url: pathToFileURL(remote).toString() });

        expect(answer).toMatchObject({ ok: true, value: { name: 'Team', kind: 'remote' } });
        expect(answer.ok && answer.value).not.toHaveProperty('root');

        const known = await list();

        expect(known.ok && known.value.map((origin) => origin.id)).toEqual([
            'local',
            answer.ok ? answer.value.id : '',
        ]);
    });

    it('refuses an origin whose url answers nothing and does not store it', async () => {
        const missing = pathToFileURL(join(fixture.base, 'no-such.git')).toString();
        const answer = await add({ name: 'Ghost', url: missing });

        expect(answer).toMatchObject({ ok: false, error: { code: 'origin-unreachable' } });

        const known = await list();

        expect(known.ok && known.value.map((origin) => origin.id)).toEqual(['local']);
    });

    it('refuses a url that cannot name an origin', async () => {
        await expect(add({ name: 'Odd', url: 'not a url' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
    });
});

describe('emptying an origin from the renderer', () => {
    it('leaves the origin without workspaces and keeps it in the list', async () => {
        await expect(empty({ id: 'local' })).resolves.toEqual({ ok: true, value: {} });
        await expect(switchTo({ id: 'local' })).resolves.toMatchObject({
            ok: true,
            value: { workspaces: [] },
        });
        await expect(list()).resolves.toMatchObject({ ok: true, value: [{ id: 'local' }] });
    });

    /** The window shows what it read on opening until it is told otherwise. */
    it('tells the window what it emptied when the origin is the one on screen', async () => {
        const sent: unknown[] = [];

        await switchTo({ id: 'local' });

        const unbind = bindRuntimeWindow({
            isDestroyed: () => false,
            webContents: { send: (channel, message) => sent.push({ channel, message }) },
        });

        await empty({ id: 'local' });
        unbind();

        expect(sent).toContainEqual({
            channel: CHANNELS.repoChanged,
            message: { changes: [{ area: 'repo' }, { area: 'globals' }] },
        });
    });

    /** An agent adds origins from its own process, and writes the list the app reads. */
    it('tells the window about an origin another process adds', async () => {
        const sent: unknown[] = [];
        const unbind = bindRuntimeWindow({
            isDestroyed: () => false,
            webContents: { send: (channel, message) => sent.push({ channel, message }) },
        });

        const url = 'https://example.invalid/agent.git';
        const added = createOrigin({ id: 'agent', name: 'Agent', url });

        await rememberOrigin(fixture.userData, { ...added, root: join(fixture.base, 'agent') });

        await vi.waitFor(
            () => {
                expect(sent).toContainEqual({
                    channel: CHANNELS.repoChanged,
                    message: { changes: [{ area: 'origins' }] },
                });
            },
            { interval: 20, timeout: 5000 },
        );
        unbind();
    });

    it('commits the emptying in the act, with a clean tree behind it', async () => {
        await empty({ id: 'local' });

        await expect(lastSubject(fixture.localRoot)).resolves.toBe('empty repo');
        await expect(dirtyFiles(fixture.localRoot)).resolves.toEqual([]);
    });

    it('takes the global variables with it, in the same change', async () => {
        await reshapeRepo(
            {
                root: fixture.localRoot,
                paths: ['globals.yaml'],
                change: { kind: 'update-globals' },
            },
            () =>
                writeGlobals(fixture.localRoot, {
                    variables: [{ name: 'host', value: 'x', enabled: true, secret: false }],
                }),
        );

        await empty({ id: 'local' });
        await everyTurnOver();

        await expect(fixture.exists(fixture.localRoot, 'globals.yaml')).resolves.toBe(false);
        await expect(lastFiles(fixture.localRoot)).resolves.toContain('globals.yaml');
        await expect(dirtyFiles(fixture.localRoot)).resolves.toEqual([]);
    });

    it('lets go of what scripts set in that origin and in no other', async () => {
        const places = ['local', 'team'].map((origin) => ({
            origin,
            workspaceId: 'pagos',
            environmentId: null,
        }));

        for (const place of places) {
            const generation = fixture.scriptVariables.generation(place);

            fixture.scriptVariables.apply(place, generation, [{ name: 'token', value: 't' }]);
        }

        await empty({ id: 'local' });

        expect(places.map((place) => fixture.scriptVariables.values(place))).toEqual([
            {},
            { token: 't' },
        ]);
    });

    it('refuses an origin the machine does not know', async () => {
        await expect(empty({ id: 'nowhere' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
    });
});
