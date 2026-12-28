import { createEnvironment, parseEnvironment, slugify, type Environment } from '@mandor/schema';
import { createFakeBridge, type FakeBridge } from '@mandor/ipc/testing';
import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEnvStore } from '../src/env-store.js';

const WORKSPACE_ID = 'payments';

let environments: Environment[];

function bridge(): FakeBridge {
    return createFakeBridge({
        environment: {
            create: ({ name, id = slugify(name) }) => {
                const environment = createEnvironment({ id, name });

                environments.push(environment);

                return Promise.resolve(success(environment));
            },
            list: () => Promise.resolve(success(environments)),
            update: ({ environmentId, changes }) => {
                const current = environments.find((entry) => entry.id === environmentId);
                const updated = parseEnvironment({ ...current, ...changes });

                environments = environments.map((entry) =>
                    entry.id === environmentId ? updated : entry,
                );

                return Promise.resolve(success(updated));
            },
            delete: ({ environmentId }) => {
                environments = environments.filter((entry) => entry.id !== environmentId);

                return Promise.resolve(success({}));
            },
        },
    });
}

beforeEach(() => {
    environments = [];
});

/** What `environment-list-actions` paints and takes back. */
describe('what is changed in the list, before main answers', () => {
    function held(
        fake: FakeBridge,
        method: 'create' | 'delete' | 'saveActive' | 'saveDefault' | 'update',
    ) {
        const answers: ((taken: boolean) => void)[] = [];
        const real = fake.environment[method] as (request: never) => Promise<unknown>;

        vi.spyOn(fake.environment, method).mockImplementation(((request: never) => {
            const { promise, resolve } = Promise.withResolvers<boolean>();

            answers.push(resolve);

            return promise.then((taken) =>
                taken ? real(request) : failure('fs-write', 'refused'),
            );
        }) as never);

        return async (at: number, taken = true) => {
            await vi.waitFor(() => {
                expect(answers.length).toBeGreaterThan(at);
            });
            answers[at]?.(taken);
        };
    }

    async function opened(fake = bridge()) {
        const store = createEnvStore(fake);

        await store.getState().load(WORKSPACE_ID);

        return store;
    }

    function names(store: ReturnType<typeof createEnvStore>): string[] {
        return store.getState().environments.map((entry) => entry.name);
    }

    it('is on the list and chosen at once, and both are taken back on refusal', async () => {
        const fake = bridge();
        const answer = held(fake, 'create');
        const store = await opened(fake);
        const made = store.getState().create(WORKSPACE_ID, 'Local', 'local');

        expect(names(store)).toEqual(['Local']);
        expect(store.getState().activeEnvironmentIds[WORKSPACE_ID]).toBe('local');

        await answer(0, false);

        await expect(made).resolves.toBeNull();
        expect(names(store)).toEqual([]);
        expect(store.getState().activeEnvironmentIds[WORKSPACE_ID]).toBeUndefined();
        expect(store.getState().error).toBe('fs-write');
    });

    it('takes five at once', async () => {
        const fake = bridge();
        const answer = held(fake, 'create');
        const store = await opened(fake);
        const made = ['a', 'b', 'c', 'd', 'e'].map((id) =>
            store.getState().create(WORKSPACE_ID, id.toUpperCase(), id),
        );

        expect(names(store)).toEqual(['A', 'B', 'C', 'D', 'E']);

        for (const at of [0, 1, 2, 3, 4]) {
            await answer(at);
        }

        await expect(Promise.all(made)).resolves.toEqual(['a', 'b', 'c', 'd', 'e']);
        expect(names(store)).toEqual(['A', 'B', 'C', 'D', 'E']);
    });

    it('is off the list at once, and comes back chosen on refusal', async () => {
        const fake = bridge();

        environments = [createEnvironment({ id: 'prod', name: 'Prod' })];
        vi.spyOn(fake.environment, 'loadActive').mockResolvedValue(
            success({ [WORKSPACE_ID]: 'prod' }),
        );

        const answer = held(fake, 'delete');
        const store = await opened(fake);
        const removed = store.getState().remove(WORKSPACE_ID, 'prod');

        expect(names(store)).toEqual([]);
        expect(store.getState().activeEnvironmentIds[WORKSPACE_ID]).toBeUndefined();

        await answer(0, false);

        await expect(removed).resolves.toBe(false);
        expect(names(store)).toEqual(['Prod']);
        expect(store.getState().activeEnvironmentIds[WORKSPACE_ID]).toBe('prod');
    });

    it('is renamed on the list at once, and gives the name back copyable if refused', async () => {
        const fake = bridge();

        environments = [createEnvironment({ id: 'prod', name: 'Prod' })];

        const answer = held(fake, 'update');
        const store = await opened(fake);
        const renamed = store.getState().update(WORKSPACE_ID, 'prod', { name: 'Production' });

        expect(names(store)).toEqual(['Production']);

        await answer(0, false);

        await expect(renamed).resolves.toBe(false);
        expect(names(store)).toEqual(['Prod']);
        expect(store.getState().errorDetail).toBe('Production');

        store.getState().clearError();

        expect(store.getState().errorDetail).toBeUndefined();
    });

    it('paints nothing in the workspace the window moved to', async () => {
        const fake = bridge();
        const answer = held(fake, 'create');
        const store = await opened(fake);
        const made = store.getState().create(WORKSPACE_ID, 'Local', 'local');

        vi.spyOn(fake.environment, 'list').mockResolvedValueOnce(success([]));
        await store.getState().load('other');

        expect(names(store)).toEqual([]);

        await answer(0);
        await made;

        expect(names(store)).toEqual([]);
    });

    it.each([
        ['saveActive', 'setActive', 'activeEnvironmentIds'],
        ['saveDefault', 'setDefault', 'defaultEnvironmentIds'],
    ] as const)('shows what %s is asked at once, and takes it back', async (method, set, kept) => {
        const fake = bridge();
        const answer = held(fake, method);
        const store = await opened(fake);
        const saved = store.getState()[set](WORKSPACE_ID, 'prod');

        expect(store.getState()[kept][WORKSPACE_ID]).toBe('prod');

        await answer(0, false);
        await saved;

        expect(store.getState()[kept][WORKSPACE_ID]).toBeUndefined();
        expect(store.getState().error).toBe('fs-write');
    });
});
