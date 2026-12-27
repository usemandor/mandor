import {
    CollectionSidebar,
    collectionStore,
    ItemTab,
    itemLeaf,
    itemResource,
} from '@mandor/collections';
import { success } from '@mandor/ipc';
import { createOperationItem, OPERATION_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { originName, selectGroupOfTab, shellStore, TabProvider } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    OperationItemKind,
    operationsStore,
} from '../../../../src/renderer/features/operations/index.js';
import { AppProviders } from '../../support/app-providers.js';
import { lazyLoaded, OPERATION_SHEET } from '../../support/lazy-loaded.js';

const TICK: CollectionNode = {
    itemKind: OPERATION_ITEM_KIND,
    kind: 'item',
    name: 'Tick',
    path: 'tick',
    tags: [],
};

let unregister: () => void = () => undefined;
let resource = '';

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([TICK]));
    collectionStore.getState().reset();
    collectionStore.getState().setNodes([TICK]);
    operationsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    resource = itemResource(originName(), 'events', 'tick');
    unregister = render(<OperationItemKind />, { wrapper: AppProviders }).unmount;
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    unregister();
    unregister = () => undefined;
    operationsStore.getState().reset();
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('the operation leaf in the collection', () => {
    /** The icon is the registry's answer: the row only asks the leaf what an operation looks like. */
    it('wears on an operation the mark of GraphQL, like the connection it goes through', () => {
        const Glyph = itemLeaf(OPERATION_ITEM_KIND)?.component ?? (() => null);
        const { container } = render(<Glyph size="sm" />);

        expect(container.firstChild).toHaveAttribute('data-transport', 'graphql');
    });

    it('draws a row for the operation of the workspace', async () => {
        render(<CollectionSidebar />, { wrapper: AppProviders });

        expect(await screen.findByRole('treeitem', { name: 'Tick' })).toBeInTheDocument();
    });

    /** With no GraphQL connection in front there is no composer to land in: a tab of its own opens. */
    it('opens a tab of the item when the row is picked and no connection takes it', async () => {
        render(<CollectionSidebar />, { wrapper: AppProviders });

        fireEvent.click(await screen.findByRole('treeitem', { name: 'Tick' }));

        expect(selectGroupOfTab(shellStore.getState(), 'item-events-tick')).not.toBeNull();
    });
});

describe('the tab of an operation', () => {
    it('draws the sheet of the operation on the card the body rests on', async () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            success({
                graphql: { query: 'subscription Tick { tick }', variables: '' },
                kind: OPERATION_ITEM_KIND,
                name: 'Tick',
            }),
        );

        render(
            <TabProvider value={{ resource, tabId: resource }}>
                <ItemTab />
            </TabProvider>,
            { wrapper: AppProviders },
        );

        // The sheet loads the first time one is drawn: the test waits for that load, then for the
        // card to hold it, which comes after the item is read.
        await lazyLoaded(OPERATION_SHEET);
        await waitFor(() => {
            expect(byPart('card')).toContainElement(byPart('sheet'));
        });
    });

    /** Two views of one item are one file: reading it twice would be two answers about one truth. */
    it('reads the item once when the same one is open in two groups', async () => {
        const readItem = vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            success({
                graphql: { query: '{ a }', variables: '' },
                kind: OPERATION_ITEM_KIND,
                name: 'Tick',
            }),
        );

        render(
            <>
                <TabProvider value={{ resource, tabId: resource }}>
                    <ItemTab />
                </TabProvider>
                <TabProvider value={{ resource, tabId: resource }}>
                    <ItemTab />
                </TabProvider>
            </>,
            { wrapper: AppProviders },
        );

        await waitFor(() => {
            expect(readItem).toHaveBeenCalledTimes(1);
        });
    });

    it('lets go of the operation once its tab is gone', () => {
        operationsStore
            .getState()
            .setOperation(
                resource,
                createOperationItem({ graphql: { query: '{ a }', variables: '' }, name: 'Tick' }),
            );

        itemLeaf(OPERATION_ITEM_KIND)?.release?.(resource);

        expect(operationsStore.getState().operations[resource]).toBeUndefined();
    });
});
