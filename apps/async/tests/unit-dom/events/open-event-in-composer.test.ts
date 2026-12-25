import { collectionStore } from '@mandor/collections';
import type { CollectionNode } from '@mandor/schema';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import { selectActiveTabId, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import {
    composerEventsStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { openEventInComposer } from '../../../src/renderer/events/open-event-in-composer.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { portDialing } from '../support/outbound-port-of.js';

vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
    success({ kind: 'message', name: 'saludo', payload: 'hola', payloadType: 'json' }),
);

const RESOURCE = 'mandor://local/events/item/message/saludo';

const NODES: CollectionNode[] = [
    {
        children: [
            {
                itemKind: 'message',
                kind: 'item',
                name: 'saludo',
                path: 'message/saludo',
                tags: [],
            },
        ],
        kind: 'folder',
        name: 'message',
        path: 'message',
    },
];

async function flush(connectionId: string): Promise<void> {
    await vi.waitFor(() => {
        expect(composerEventsStore.getState().byConnection[connectionId]).toBeDefined();
    });
}

let release = (): void => undefined;

afterEach(() => {
    release();
});

beforeEach(() => {
    release = registerOutboundPort(
        portDialing({ alpha: 'websocket', beta: 'websocket', gamma: 'socketio' }),
    );
    shellStore.getState().reset();
    collectionStore.getState().setNodes(NODES);
    composerEventsStore.getState().reset();
    socketIoComposerStore.getState().reset();
});

describe('opening an event in the composer', () => {
    it('lands the event in the connection of the active group', async () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'alpha',
            kind: 'connection',
            resource: 'mandor://local/connection/alpha',
        });

        expect(openEventInComposer('message', RESOURCE, vi.fn())).toBe(true);

        await flush('alpha');

        expect(composerEventsStore.getState().byConnection['alpha']).toMatchObject({
            dirty: false,
            eventName: 'saludo',
            eventResource: RESOURCE,
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });
        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
    });

    it('lands the event in the connection tab the user is on, not the first of the group', async () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'alpha',
            kind: 'connection',
            resource: 'mandor://local/connection/alpha',
        });
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'beta',
            kind: 'connection',
            resource: 'mandor://local/connection/beta',
        });
        shellStore.getState().setActiveTab(ROOT_GROUP_ID, 'beta');

        expect(openEventInComposer('message', RESOURCE, vi.fn())).toBe(true);

        await flush('beta');

        expect(composerEventsStore.getState().byConnection['beta']).toMatchObject({
            eventName: 'saludo',
            eventResource: RESOURCE,
        });
        expect(composerEventsStore.getState().byConnection['alpha']).toBeUndefined();
        expect(selectActiveTabId(shellStore.getState())).toBe('beta');
    });

    it('says no when no connection is open, and opens nothing itself', () => {
        expect(openEventInComposer('message', RESOURCE, vi.fn())).toBe(false);
        expect(composerEventsStore.getState().byConnection).toEqual({});
    });

    /** Each kind of message goes to the connection that sends it, and to no other. */
    it.each([
        ['message', 'gamma'],
        ['socketio', 'alpha'],
    ] as const)('leaves a %s out of the connection that cannot send it', (kind, id) => {
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id,
            kind: 'connection',
            resource: `mandor://local/connection/${id}`,
        });

        expect(openEventInComposer(kind, RESOURCE, vi.fn())).toBe(false);
    });

    it('lands a Socket.IO message in its own composer, past a WebSocket in front', async () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'gamma',
            kind: 'connection',
            resource: 'mandor://local/connection/gamma',
        });
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'alpha',
            kind: 'connection',
            resource: 'mandor://local/connection/alpha',
        });
        vi.mocked(asyncBridge.collections.readItem).mockResolvedValueOnce(
            success({ kind: 'socketio', name: 'saludo', payload: 'hola', payloadType: 'json' }),
        );

        expect(openEventInComposer('socketio', RESOURCE, vi.fn())).toBe(true);

        await vi.waitFor(() => {
            expect(socketIoComposerStore.getState().byConnection['gamma']).toMatchObject({
                eventResource: RESOURCE,
                expectAck: { enabled: false, timeoutMs: 10_000 },
            });
        });
        expect(composerEventsStore.getState().byConnection).toEqual({});
    });
});
