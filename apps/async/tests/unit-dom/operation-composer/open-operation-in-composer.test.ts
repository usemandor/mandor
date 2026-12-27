import { collectionStore } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { selectActiveTabId, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { openOperationInComposer } from '../../../src/renderer/operation-composer/open-operation-in-composer.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { portDialing } from '../support/outbound-port-of.js';

vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
    success({
        graphql: { query: 'subscription Tick { tick }', variables: '{}' },
        kind: 'operation',
        name: 'tick',
    }),
);

const RESOURCE = 'mandor://local/events/item/operation/tick';

const NODES: CollectionNode[] = [
    {
        children: [
            { itemKind: 'operation', kind: 'item', name: 'tick', path: 'operation/tick', tags: [] },
        ],
        kind: 'folder',
        name: 'operation',
        path: 'operation',
    },
];

function connectionTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id,
        kind: 'connection',
        resource: `mandor://local/connection/${id}`,
    });
}

let release = (): void => undefined;

beforeEach(() => {
    shellStore.getState().reset();
    collectionStore.getState().setNodes(NODES);
    operationComposerStore.getState().reset();
    release = registerOutboundPort(portDialing({ alpha: 'graphql', beta: 'websocket' }));
});

afterEach(() => {
    release();
});

describe('opening an operation in the composer', () => {
    it('lands the operation in the GraphQL connection in front', async () => {
        connectionTab('alpha');

        expect(openOperationInComposer(RESOURCE, vi.fn())).toBe(true);

        await vi.waitFor(() => {
            expect(operationComposerStore.getState().byConnection['alpha']).toBeDefined();
        });

        expect(operationComposerStore.getState().byConnection['alpha']).toEqual({
            dirty: false,
            graphql: { query: 'subscription Tick { tick }', variables: '{}' },
            name: 'tick',
            resource: RESOURCE,
        });
        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
    });

    it('says no with a connection of another transport in front, and lands nothing', () => {
        connectionTab('beta');

        expect(openOperationInComposer(RESOURCE, vi.fn())).toBe(false);
        expect(operationComposerStore.getState().byConnection).toEqual({});
    });

    it('brings forward the GraphQL connection behind one that sends messages', async () => {
        connectionTab('alpha');
        connectionTab('beta');

        expect(openOperationInComposer(RESOURCE, vi.fn())).toBe(true);

        await vi.waitFor(() => {
            expect(operationComposerStore.getState().byConnection['alpha']).toBeDefined();
        });
        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
    });

    it('says no when no connection is open', () => {
        expect(openOperationInComposer(RESOURCE, vi.fn())).toBe(false);
        expect(operationComposerStore.getState().byConnection).toEqual({});
    });
});
