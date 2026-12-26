import { collectionStore, itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { createMessageItem } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { onItemWritten } from '../../../../../src/renderer/composer/item-written.js';
import {
    flushPendingMessageWrite,
    scheduleMessageWrite,
} from '../../../../../src/renderer/features/messages/lib/pending-message-write.js';
import { messagesStore } from '../../../../../src/renderer/features/messages/messages-store.js';

const RESOURCE = itemResource('Local', 'local', 'saludo');

const ON_DISK = {
    ...createMessageItem({ name: 'saludo', payload: 'del disco' }),
    kind: 'message' as const,
};

beforeEach(() => {
    vi.restoreAllMocks();
    messagesStore.getState().reset();
    messagesStore.getState().setMessage(RESOURCE, ON_DISK);
});

afterEach(async () => {
    await flushPendingMessageWrite(RESOURCE);
});

describe('a message written after it was renamed', () => {
    it('keeps the name the item took, not the one the tab read', async () => {
        const writeItem = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue(success({}));

        collectionStore.getState().setNodes([
            {
                examples: [],
                itemKind: 'message',
                kind: 'item',
                name: 'bienvenida',
                path: 'saludo',
                tags: [],
            },
        ]);
        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'hola' }, vi.fn());
        await flushPendingMessageWrite(RESOURCE);

        expect(writeItem.mock.calls[0]?.[0].fields.name).toBe('bienvenida');
    });
});

describe('a message whose write is refused', () => {
    /** The keystroke before the last one was never on the file: going back to it is not undoing. */
    it('goes back to what the file holds, not to the edit before the last', async () => {
        const onError = vi.fn();

        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(failure('fs-write', 'no'));
        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'h' }, onError);
        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'ho' }, onError);
        await flushPendingMessageWrite(RESOURCE);

        expect(messagesStore.getState().messages[RESOURCE]).toEqual(ON_DISK);
        expect(onError).toHaveBeenCalledWith('fs-write');
    });
});

describe('a message typed on while its write is refused', () => {
    /** What the file never took is not what a refusal goes back to, and new typing is not undone. */
    it('keeps the later text on screen, and goes back to the file if that is refused too', async () => {
        const answers: (() => void)[] = [];

        vi.spyOn(asyncBridge.collections, 'writeItem').mockImplementation(
            () =>
                new Promise((resolve) => {
                    answers.push(() => {
                        resolve(failure('fs-write', 'no'));
                    });
                }),
        );
        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'h' }, vi.fn());

        const first = flushPendingMessageWrite(RESOURCE);

        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'hola' }, vi.fn());
        answers[0]?.();
        await first;

        expect(messagesStore.getState().messages[RESOURCE]).toMatchObject({ payload: 'hola' });

        const second = flushPendingMessageWrite(RESOURCE);

        answers[1]?.();
        await second;

        expect(messagesStore.getState().messages[RESOURCE]).toEqual(ON_DISK);
    });
});

describe('who hears of the write', () => {
    it('is told its tab wrote the item, once it is on the file', async () => {
        const heard = vi.fn();
        const stop = onItemWritten(heard);

        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));
        scheduleMessageWrite(RESOURCE, { ...ON_DISK, payload: 'hola' }, vi.fn());

        expect(heard).not.toHaveBeenCalled();

        await flushPendingMessageWrite(RESOURCE);
        stop();

        expect(heard.mock.calls).toEqual([[RESOURCE, 'tab']]);
    });
});
