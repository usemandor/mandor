import { collectionStore, itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { createOperationItem, OPERATION_ITEM_KIND } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { onItemWritten } from '../../../../../src/renderer/composer/item-written.js';
import {
    flushPendingOperationWrite,
    scheduleOperationWrite,
} from '../../../../../src/renderer/features/operations/lib/pending-operation-write.js';
import { operationsStore } from '../../../../../src/renderer/features/operations/operations-store.js';

const RESOURCE = itemResource('Local', 'local', 'tick');

const ON_DISK = createOperationItem({
    description: 'Ticks',
    graphql: { query: 'subscription { tick }', variables: '' },
    name: 'tick',
});

beforeEach(() => {
    vi.restoreAllMocks();
    operationsStore.getState().reset();
    operationsStore.getState().setOperation(RESOURCE, ON_DISK);
});

afterEach(async () => {
    await flushPendingOperationWrite(RESOURCE);
});

describe('an operation written after it was edited', () => {
    it('writes the operation as an item of its kind, with the description it had', async () => {
        const writeItem = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue(success({}));

        scheduleOperationWrite(
            RESOURCE,
            { ...ON_DISK, graphql: { query: 'subscription Tick { tick }', variables: '' } },
            vi.fn(),
        );
        await flushPendingOperationWrite(RESOURCE);

        expect(writeItem.mock.calls[0]?.[0].fields).toMatchObject({
            description: 'Ticks',
            graphql: { query: 'subscription Tick { tick }' },
            kind: OPERATION_ITEM_KIND,
        });
    });

    it('keeps the name the item took, not the one the tab read', async () => {
        const writeItem = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue(success({}));

        collectionStore.getState().setNodes([
            {
                examples: [],
                itemKind: OPERATION_ITEM_KIND,
                kind: 'item',
                name: 'latido',
                path: 'tick',
                tags: [],
            },
        ]);
        scheduleOperationWrite(RESOURCE, { ...ON_DISK }, vi.fn());
        await flushPendingOperationWrite(RESOURCE);

        expect(writeItem.mock.calls[0]?.[0].fields.name).toBe('latido');
    });

    it('shows the edit at once, before it reaches the file', () => {
        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));

        scheduleOperationWrite(
            RESOURCE,
            { ...ON_DISK, graphql: { query: '{ a }', variables: '' } },
            vi.fn(),
        );

        expect(operationsStore.getState().operations[RESOURCE]?.graphql.query).toBe('{ a }');
    });
});

describe('an operation whose write is refused', () => {
    /** The keystroke before the last one was never on the file: going back to it is not undoing. */
    it('goes back to what the file holds, not to the edit before the last', async () => {
        const onError = vi.fn();

        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(failure('fs-write', 'no'));
        scheduleOperationWrite(
            RESOURCE,
            { ...ON_DISK, graphql: { query: '{ a', variables: '' } },
            onError,
        );
        scheduleOperationWrite(
            RESOURCE,
            { ...ON_DISK, graphql: { query: '{ ab', variables: '' } },
            onError,
        );
        await flushPendingOperationWrite(RESOURCE);

        expect(operationsStore.getState().operations[RESOURCE]).toEqual(ON_DISK);
        expect(onError).toHaveBeenCalledWith('fs-write');
    });
});

describe('an operation typed on while its write is refused', () => {
    /** What the file never took is not what a refusal goes back to, and new typing is not undone. */
    it('keeps the later text on screen, and goes back to the file if that is refused too', async () => {
        const answers: (() => void)[] = [];
        const typed = (query: string) => ({ ...ON_DISK, graphql: { query, variables: '' } });
        const query = () => operationsStore.getState().operations[RESOURCE]?.graphql.query;

        vi.spyOn(asyncBridge.collections, 'writeItem').mockImplementation(
            () =>
                new Promise((resolve) => {
                    answers.push(() => {
                        resolve(failure('fs-write', 'no'));
                    });
                }),
        );
        scheduleOperationWrite(RESOURCE, typed('{ a'), vi.fn());

        const first = flushPendingOperationWrite(RESOURCE);

        scheduleOperationWrite(RESOURCE, typed('{ a }'), vi.fn());
        answers[0]?.();
        await first;

        expect(query()).toBe('{ a }');

        const second = flushPendingOperationWrite(RESOURCE);

        answers[1]?.();
        await second;

        expect(operationsStore.getState().operations[RESOURCE]).toEqual(ON_DISK);
    });
});

describe('who hears of the write', () => {
    it('is told its tab wrote the item, once it is on the file', async () => {
        const heard = vi.fn();
        const stop = onItemWritten(heard);

        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));
        scheduleOperationWrite(RESOURCE, ON_DISK, vi.fn());

        expect(heard).not.toHaveBeenCalled();

        await flushPendingOperationWrite(RESOURCE);
        stop();

        expect(heard.mock.calls).toEqual([[RESOURCE, 'tab']]);
    });
});
