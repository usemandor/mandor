import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import { MESSAGE_ITEM_KIND, OPERATION_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import type { ComposedKind } from '../../../src/renderer/composer/composed-kind.js';
import { COMPOSERS } from '../../../src/renderer/composer/composers.js';
import { mountItem } from '../../../src/renderer/composer/mount-item.js';
import {
    composerEventsStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';

type Read = Awaited<ReturnType<typeof asyncBridge.collections.readItem>>;

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

/** What each kind of item looks like in its file when it reads fine. */
const BODY: Record<ComposedKind, Record<string, unknown>> = {
    message: { kind: MESSAGE_ITEM_KIND, payload: 'hola' },
    socketio: { kind: SOCKETIO_MESSAGE_ITEM_KIND, payload: 'hola' },
    operation: { graphql: { query: '{ a }', variables: '' }, kind: OPERATION_ITEM_KIND },
};

function item(name: string, connectionId = 'alpha') {
    return {
        connectionId,
        name,
        path: name,
        resource: `mandor://local/events/item/${name}`,
        workspaceId: 'events',
    };
}

function fileOf(name: string, kind: ComposedKind = 'message'): Read {
    return success({ ...BODY[kind], name }) as Read;
}

/** Reads that answer when the test says, by the path asked. */
function gatedReads(): Map<string, (answer: Read) => void> {
    const gates = new Map<string, (answer: Read) => void>();

    readItem.mockImplementation(
        ({ path }) =>
            new Promise<Read>((resolve) => {
                gates.set(path, resolve);
            }),
    );

    return gates;
}

beforeEach(() => {
    readItem.mockReset();
    composerEventsStore.getState().reset();
    socketIoComposerStore.getState().reset();
    operationComposerStore.getState().reset();
    shellStore.getState().reset();

    for (const id of ['alpha', 'beta']) {
        shellStore.getState().openTab(ROOT_GROUP_ID, { id, kind: 'connection', resource: id });
    }
});

describe('two items asked for on one connection', () => {
    it('keeps the one asked for last when an earlier read answers late', async () => {
        const gates = gatedReads();
        const first = mountItem('message', item('a'));
        const second = mountItem('message', item('b'));

        await vi.waitFor(() => {
            expect(gates.size).toBe(2);
        });
        gates.get('b')?.(fileOf('b'));
        await second;
        gates.get('a')?.(fileOf('a'));
        await first;

        expect(COMPOSERS.message.held('alpha')).toBe(item('b').resource);
    });

    it('drops a read in flight when the item already mounted is asked for again', async () => {
        readItem.mockResolvedValue(fileOf('b'));
        await mountItem('message', item('b'));

        const gates = gatedReads();
        const other = mountItem('message', item('a'));

        await vi.waitFor(() => {
            expect(gates.size).toBe(1);
        });
        await mountItem('message', item('b'));
        gates.get('a')?.(fileOf('a'));
        await other;

        expect(COMPOSERS.message.held('alpha')).toBe(item('b').resource);
    });

    it('lets the read of one connection alone when another one asks', async () => {
        const gates = gatedReads();
        const first = mountItem('message', item('a'));
        const second = mountItem('message', item('b', 'beta'));

        await vi.waitFor(() => {
            expect(gates.size).toBe(2);
        });
        gates.get('b')?.(fileOf('b'));
        gates.get('a')?.(fileOf('a'));
        await Promise.all([first, second]);

        expect(COMPOSERS.message.held('alpha')).toBe(item('a').resource);
        expect(COMPOSERS.message.held('beta')).toBe(item('b').resource);
    });
});
