import { collectionStore, openItem } from '@mandor/collections';
import { leavesOf, ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { CollectionNode, ConnectionTransport } from '@mandor/schema';
import { selectActiveTabId, shellStore } from '@mandor/shell';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { openInComposer } from '../../../src/renderer/composer/open-in-composer.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { MessageItemKinds } from '../../../src/renderer/features/messages/MessageItemKinds.js';
import { OperationItemKind } from '../../../src/renderer/features/operations/OperationItemKind.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { AppProviders } from '../support/app-providers.js';
import { portDialing } from '../support/outbound-port-of.js';

const TICK = 'mandor://local/events/item/tick';

const NODES: CollectionNode[] = [
    { itemKind: 'operation', kind: 'item', name: 'tick', path: 'tick', tags: [] },
    { itemKind: 'message', kind: 'item', name: 'saludo', path: 'saludo', tags: [] },
];

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

/** The connections of the workspace: what each one dials. */
const DIALED: Record<string, ConnectionTransport> = { alpha: 'graphql', beta: 'websocket' };

const UNDO: (() => void)[] = [];

function connectionTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id,
        kind: 'connection',
        resource: `mandor://local/connection/${id}`,
    });
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    collectionStore.getState().setNodes(NODES);
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    readItem
        .mockReset()
        .mockImplementation(({ path }) =>
            Promise.resolve(
                success(
                    path === 'tick'
                        ? { graphql: { query: '{ tick }' }, kind: 'operation', name: 'tick' }
                        : { kind: 'message', name: 'saludo', payload: 'hola', payloadType: 'json' },
                ),
            ),
        );
    // The kinds as the app declares them: the tree opens through them.
    render(createElement(MessageItemKinds), { wrapper: AppProviders });
    render(createElement(OperationItemKind), { wrapper: AppProviders });
    UNDO.push(registerOutboundPort(portDialing(DIALED)));
});

afterEach(() => {
    cleanup();

    for (const undo of UNDO.splice(0)) {
        undo();
    }
});

describe('opening from the collection what a connection sends', () => {
    it('mounts an operation on the GraphQL connection of another group, past a WebSocket', async () => {
        connectionTab('alpha');
        shellStore.getState().openTabAside({
            id: 'beta',
            kind: 'connection',
            resource: 'mandor://local/connection/beta',
        });

        expect(selectActiveTabId(shellStore.getState())).toBe('beta');

        openItem('events', 'tick', { itemKind: 'operation' });

        await vi.waitFor(() => {
            expect(operationComposerStore.getState().byConnection['alpha']?.resource).toBe(TICK);
        });
        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
        expect(leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs)).toHaveLength(2);
    });

    /** Only GraphQL, open or merely registered: a message has nobody to take it. */
    it.each([['open'], ['only registered']])(
        'gives a message its own tab with the GraphQL connection %s',
        (state) => {
            if (state === 'open') {
                connectionTab('alpha');
            }

            openItem('events', 'saludo', { itemKind: 'message' });

            const tabs = leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);

            expect(tabs.at(-1)?.kind).toBe('item');
            expect(composerEventsStore.getState().byConnection).toEqual({});
        },
    );

    it('brings to the front, unread, what a connection already has mounted', async () => {
        connectionTab('alpha');
        operationComposerStore.getState().select('alpha', {
            graphql: { query: '{ a }', variables: '' },
            name: 'tick',
            resource: TICK,
        });
        operationComposerStore.getState().setGraphql('alpha', { query: '{ b }', variables: '' });
        connectionTab('beta');

        expect(openInComposer('operation', TICK, vi.fn())).toBe(true);

        await vi.waitFor(() => {
            expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
        });
        expect(readItem).not.toHaveBeenCalled();
        expect(operationComposerStore.getState().byConnection['alpha']?.graphql.query).toBe(
            '{ b }',
        );
    });

    it('says no to a folder or to a path the collection does not hold', () => {
        connectionTab('alpha');

        expect(openInComposer('operation', 'mandor://local/events/item/nothing', vi.fn())).toBe(
            false,
        );
    });
});
