import { itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { formatResourceUri } from '@mandor/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import {
    loadOperation,
    operationOf,
} from '../../../../../src/renderer/features/operations/lib/load-operation.js';
import { operationsStore } from '../../../../../src/renderer/features/operations/operations-store.js';

const RESOURCE = itemResource('Local', 'local', 'tick');
const ON_DISK = {
    graphql: { operationName: 'Tick', query: 'subscription Tick { tick }', variables: '' },
    kind: 'operation',
    name: 'tick',
};

beforeEach(() => {
    vi.restoreAllMocks();
    operationsStore.getState().reset();
});

describe('reading the body of an operation', () => {
    it('is the operation the file says', () => {
        expect(operationOf(ON_DISK)?.graphql.query).toBe('subscription Tick { tick }');
    });

    /** A body Mandor cannot read is a fault of the file: nothing is thrown at the tab. */
    it('is nothing when the file says something that is not an operation', () => {
        expect(operationOf({ kind: 'operation', name: 'tick', graphql: 5 })).toBeNull();
        expect(operationOf('hola')).toBeNull();
    });
});

describe('bringing an operation off disk', () => {
    it('keeps what the file said under the resource', async () => {
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(success(ON_DISK));

        expect(await loadOperation(RESOURCE)).toBeNull();
        expect(operationsStore.getState().operations[RESOURCE]?.name).toBe('tick');
    });

    it('reads it once when two views ask at the same time', async () => {
        const read = vi
            .spyOn(asyncBridge.collections, 'readItem')
            .mockResolvedValue(success(ON_DISK));

        await Promise.all([loadOperation(RESOURCE), loadOperation(RESOURCE)]);
        await loadOperation(RESOURCE);

        expect(read).toHaveBeenCalledTimes(1);
    });

    it('keeps the second view waiting for the read in flight', async () => {
        type Answer = Awaited<ReturnType<typeof asyncBridge.collections.readItem>>;

        const answer = Promise.withResolvers<Answer>();

        vi.spyOn(asyncBridge.collections, 'readItem').mockReturnValue(answer.promise);

        const first = loadOperation(RESOURCE);
        const second = loadOperation(RESOURCE).then(
            () => operationsStore.getState().operations[RESOURCE]?.name,
        );

        // Past the turn the second one would have answered in, had it not waited.
        await new Promise((resolve) => setTimeout(resolve, 0));
        answer.resolve(success(ON_DISK));

        expect(await second).toBe('tick');
        await first;
    });

    it('gives back the code of a read that failed, and keeps nothing', async () => {
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(failure('fs-read', 'no'));

        expect(await loadOperation(RESOURCE)).toBe('fs-read');
        expect(operationsStore.getState().operations[RESOURCE]).toBeUndefined();
        expect(operationsStore.getState().reading).toEqual([]);
    });

    it('says the file is unreadable when it holds something that is not an operation', async () => {
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
            success({ kind: 'operation', name: 'tick', graphql: 5 }),
        );

        expect(await loadOperation(RESOURCE)).toBe('fs-read');
    });

    it('reads nothing for a resource that names no item', async () => {
        const read = vi.spyOn(asyncBridge.collections, 'readItem');

        await loadOperation(
            formatResourceUri({
                scope: 'workspace',
                repo: 'local',
                workspace: 'local',
                kind: 'doc',
                path: 'notas.md',
            }),
        );

        expect(read).not.toHaveBeenCalled();
    });
});
