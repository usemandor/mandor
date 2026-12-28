import { renameCollectionNode } from '@mandor/collections';
import { success, type Result } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { followItem } from '../../../src/renderer/composer/follow-item.js';
import { createItemReads } from '../../../src/renderer/composer/item-reads.js';
import { createItemWrites } from '../../../src/renderer/composer/item-writes.js';
import { readItemIntoTab } from '../../../src/renderer/composer/read-item-into-tab.js';
import { rewriteItem } from '../../../src/renderer/composer/rewrite-item.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';

const RESOURCE = 'mandor://local/events/item/message/saludo';
const PATH = 'message/saludo';

type Message = { name: string };

function typed(): Promise<void> {
    const writes = createItemWrites<Message>({
        fieldsOf: ({ name }) => ({ kind: 'message', name }),
        show: () => undefined,
        shown: () => undefined,
    });

    writes.schedule(RESOURCE, { name: 'saludo' }, () => undefined);

    return writes.flush(RESOURCE);
}

function reads() {
    return createItemReads<Message>({
        beginRead: () => undefined,
        finishRead: () => undefined,
        flush: () => Promise.resolve(),
        parse: () => ({ name: 'saludo' }),
        reading: () => false,
        show: () => undefined,
        shown: () => undefined,
    });
}

function followed(): Promise<unknown> {
    composerEventsStore.getState().select('alpha', {
        event: '',
        eventName: 'saludo',
        eventResource: RESOURCE,
        payload: 'hola',
        payloadType: 'text',
        schema: '',
    });

    return followItem(RESOURCE);
}

function opened(): Promise<unknown> {
    const input = {
        connectionId: 'alpha',
        name: 'saludo',
        path: PATH,
        resource: RESOURCE,
        workspaceId: 'events',
    };

    return readItemIntoTab(input, () => Promise.resolve(null));
}

/** What goes to the file of a message or an operation, and by which call of main. */
const ASKED: [string, () => Promise<unknown>, 'readItem' | 'writeItem'][] = [
    ['saving what was typed', typed, 'writeItem'],
    ['showing it', () => reads().load(RESOURCE), 'readItem'],
    ['reading it again', () => reads().reload(RESOURCE), 'readItem'],
    ['opening it on a connection', opened, 'readItem'],
    ['following its file', followed, 'readItem'],
    ['writing on it from a composer', () => rewriteItem(RESOURCE, (item) => item), 'readItem'],
];

describe('what goes to the file of a message whose rename is on its way', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        composerEventsStore.getState().reset();
        vi.spyOn(asyncBridge.collections, 'tree').mockResolvedValue(success([]));
    });

    it.each(ASKED)('%s waits for the answer', async (_, ask, call) => {
        vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));
        const made = vi
            .spyOn(asyncBridge.collections, call)
            .mockResolvedValue(success({ kind: 'message', name: 'saludo' }));
        const renamed = Promise.withResolvers<Result<Record<string, never>>>();
        const renameItem = vi
            .spyOn(asyncBridge.collections, 'renameItem')
            .mockReturnValue(renamed.promise);
        const node = {
            itemKind: 'message',
            kind: 'item' as const,
            name: 'saludo',
            path: PATH,
            tags: [],
        };
        const renaming = renameCollectionNode('events', node, 'hola');

        await vi.waitFor(() => {
            expect(renameItem).toHaveBeenCalled();
        });

        const asked = ask();

        await new Promise((resolve) => setImmediate(resolve));
        expect(made).not.toHaveBeenCalled();
        renamed.resolve(success({}));

        await asked;
        await renaming;
        expect(made).toHaveBeenCalled();
    });
});
