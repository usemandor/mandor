import { success } from '@mandor/ipc';
import { createFakeBridge } from '@mandor/ipc/testing';
import { createEnvironment, type Environment } from '@mandor/schema';
import { describe, expect, it, vi } from 'vitest';

import { createEnvStore } from '../src/env-store.js';
import { rulingEnvironmentId } from '../src/lib/ruling-environment.js';

const LISTS: Record<string, Environment[]> = {
    a: [createEnvironment({ id: 'de-a', name: 'De A' })],
    b: [createEnvironment({ id: 'de-b', name: 'De B' })],
};
const CHOSEN = { a: 'de-a', b: 'de-b' };

function listOf(workspaceId: string): Environment[] {
    return LISTS[workspaceId] ?? [];
}

function bridge() {
    return createFakeBridge({
        environment: {
            create: () => Promise.resolve(success(createEnvironment({ id: 'nuevo', name: 'N' }))),
            delete: () => Promise.resolve(success({})),
            list: ({ workspaceId }) => Promise.resolve(success(listOf(workspaceId))),
            loadActive: () => Promise.resolve(success(CHOSEN)),
            update: ({ workspaceId }) =>
                Promise.resolve(success(createEnvironment({ id: `de-${workspaceId}`, name: 'N' }))),
        },
    });
}

/**
 * A field writes a while after it is typed in, so the write of the workspace just left can land
 * once the window holds the next one.
 */
describe('a write that lands after the window moved to another workspace', () => {
    it('leaves on screen the environments of the workspace it holds, and the one that rules', async () => {
        const store = createEnvStore(bridge());

        await store.getState().load('a');
        await store.getState().load('b');
        await store.getState().update('a', 'de-a', { variables: [] });

        expect(store.getState().environments).toEqual(LISTS['b']);
        expect(rulingEnvironmentId(store.getState(), 'b', undefined)).toBe('de-b');
    });

    it('does not drop the read of the workspace still being opened', async () => {
        const fake = bridge();
        const store = createEnvStore(fake);
        let answer = (): void => undefined;

        await store.getState().load('a');
        vi.spyOn(fake.environment, 'list').mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    answer = () => {
                        resolve(success(listOf('b')));
                    };
                }),
        );

        const opened = store.getState().load('b');

        await store.getState().update('a', 'de-a', { variables: [] });
        answer();
        await opened;

        expect(store.getState().readWorkspaceId).toBe('b');
        expect(store.getState().environments).toEqual(LISTS['b']);
    });

    it('does not choose an environment by the list of another workspace', async () => {
        const fake = bridge();
        const store = createEnvStore(fake);
        const saved = vi.spyOn(fake.environment, 'saveActive');

        await store.getState().load('a');
        await store.getState().load('b');
        await store.getState().create('a', 'Nuevo');
        await store.getState().remove('a', 'de-b');

        expect(saved).not.toHaveBeenCalled();
        expect(store.getState().activeEnvironmentIds).toEqual(CHOSEN);
    });

    /** A read asked before a write may answer after the one the write asked for. */
    it('does not bring back the list read before a write of the same workspace', async () => {
        const fake = bridge();
        const store = createEnvStore(fake);
        const written = [createEnvironment({ id: 'de-a', name: 'Escrito' })];
        let answer = (): void => undefined;

        await store.getState().load('a');
        vi.spyOn(fake.environment, 'loadActive').mockResolvedValue(success({ a: 'otro' }));
        vi.spyOn(fake.environment, 'list')
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        answer = () => {
                            resolve(success(listOf('a')));
                        };
                    }),
            )
            .mockResolvedValue(success(written));

        const reopened = store.getState().load('a');

        await store.getState().update('a', 'de-a', { variables: [] });
        answer();
        await reopened;

        expect(store.getState().environments).toEqual(written);
        expect(store.getState().activeEnvironmentIds).toEqual({ a: 'otro' });
    });

    /** What scripts set is read workspace by workspace: one read is not another's late answer. */
    it('does not drop what scripts set in the workspace being opened', async () => {
        const fake = bridge();
        const store = createEnvStore(fake);
        const set = [{ name: 'ticket', preview: 'tk-1' }];
        let answer = (): void => undefined;

        await store.getState().load('a');
        vi.spyOn(fake.scripts, 'readVariables').mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    answer = () => {
                        resolve(success({ environments: { 'de-b': set } }));
                    };
                }),
        );

        const opened = store.getState().load('b');

        await store.getState().update('a', 'de-a', { variables: [] });
        answer();
        await opened;

        expect(store.getState().scriptVariables['b']).toEqual({ 'de-b': set });
    });
});
