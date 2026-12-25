import { CHANNELS } from '@mandor/ipc';
import type { ChangedEntity } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PushTarget } from '../../src/ipc/push-to-window.js';
import {
    bindRuntimeWindow,
    closeOriginRuntime,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { announceConflictRecorded } from '../../src/repo/conflict-events.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

/** What a step still running and a name still being read are held by, until the test says. */
const held = vi.hoisted(() => ({
    tell: [] as ((changes: ChangedEntity[]) => void)[],
    names: [] as ((name: string) => void)[],
}));

vi.mock('../../src/sync/step-deps.js', () => ({
    stepDepsOf: (_origin: unknown, access: unknown, tell: (changes: ChangedEntity[]) => void) => {
        held.tell.push(tell);

        return { access };
    },
}));

vi.mock('../../src/repo/name-on-disk.js', () => ({
    nameOnDisk: () => new Promise<string>((resolve) => held.names.push(resolve)),
}));

const first = tempRepo();
const second = tempRepo();

const { logger } = silentReporting();

const ENVIRONMENT = 'workspaces/pagos/environments/prod.yaml';
const CHANGES: ChangedEntity[] = [{ area: 'workspace', workspaceId: 'pagos' }];

const sent: { channel: string; message: unknown }[] = [];

const target: PushTarget = {
    isDestroyed: () => false,
    webContents: { send: (channel, message) => sent.push({ channel, message }) },
};

/** A remote that cannot be reached: only what the step was handed matters here. */
const remote = {
    name: 'Team',
    kind: 'remote',
    access: () => Promise.reject(new Error('no network')),
} as const;

function heard(channel: string): unknown[] {
    return sent.filter((each) => each.channel === channel).map((each) => each.message);
}

beforeEach(() => {
    held.tell.length = 0;
    held.names.length = 0;
});

afterEach(async () => {
    closeOriginRuntime();
    await openingSettled();
});

describe('what an origin left behind still has to say', () => {
    it('tells the window what a step of the open origin brings, and nothing once left', () => {
        openOriginRuntime(runtimeOrigin(first), logger, remote);

        const unbind = bindRuntimeWindow(target);

        sent.length = 0;
        held.tell[0]?.(CHANGES);

        expect(heard(CHANNELS.repoChanged)).toEqual([{ changes: CHANGES }]);

        openOriginRuntime(runtimeOrigin(second), logger);
        sent.length = 0;
        held.tell[0]?.(CHANGES);
        unbind();

        expect(sent).toEqual([]);
    });

    it('says nothing of a clash of an origin left, not even one whose name was being read', async () => {
        const unbind = bindRuntimeWindow(target);

        sent.length = 0;
        openOriginRuntime(runtimeOrigin(first), logger);
        announceConflictRecorded(first.root(), ENVIRONMENT);
        openOriginRuntime(runtimeOrigin(second), logger);
        announceConflictRecorded(first.root(), ENVIRONMENT);
        announceConflictRecorded(second.root(), ENVIRONMENT);
        held.names.forEach((answer, index) => {
            answer(`name ${String(index)}`);
        });
        await vi.waitFor(() => {
            expect(heard(CHANNELS.conflictRecorded).length).toBeGreaterThan(0);
        });
        unbind();

        expect(heard(CHANNELS.conflictRecorded)).toEqual([
            expect.objectContaining({ name: `name ${String(held.names.length - 1)}` }),
        ]);
    });
});
