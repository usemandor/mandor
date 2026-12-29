import {
    CollectionRowAction,
    CollectionSidebar,
    CollectionsSection,
    collectionStore,
    itemResource,
    ItemTab,
    renameCollectionNode,
} from '@mandor/collections';
import { failure, leavesOf, success, type Result } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { shellStore, TabProvider } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestExampleRowActions } from '../../../../src/renderer/features/requests/index.js';
import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import {
    editRequest,
    saveRequest,
} from '../../../../src/renderer/features/requests/lib/pending-request-write.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { httpItem } from '../../support/http-item.js';
import { RequestItemKind } from '../../../../src/renderer/features/requests/RequestItemKind.js';
import { AppProviders } from '../../support/app-providers.js';

const SHOP: CollectionNode[] = [{ children: [], kind: 'collection', name: 'shop', path: 'shop' }];

const TOLD = vi.fn();

function Window({ children }: PropsWithChildren) {
    return <AppProviders onNotify={TOLD}>{children}</AppProviders>;
}

/** The disk of a create that main has not answered: nothing of it can be read before it does. */
function heldCreate() {
    let filed: CollectionNode | null = null;
    const made = Promise.withResolvers<Result<string>>();
    const create = vi.spyOn(window.mandor.collections, 'create').mockReturnValue(made.promise);

    vi.spyOn(window.mandor.collections, 'tree').mockImplementation(() =>
        Promise.resolve(success(filed === null ? SHOP : shopWith(filed))),
    );
    vi.spyOn(window.mandor.collections, 'part').mockImplementation(() =>
        Promise.resolve(
            success({ nodes: filed === null ? SHOP : shopWith(filed), standing: ['shop'] }),
        ),
    );
    vi.spyOn(window.mandor.collections, 'readItem').mockImplementation(() =>
        Promise.resolve(
            filed === null
                ? failure('fs-read', 'not there')
                : success({
                      kind: REQUEST_ITEM_KIND,
                      method: 'GET',
                      name: filed.name,
                      url: '',
                  }),
        ),
    );

    return {
        path: (): string => `shop/${create.mock.calls[0]?.[0].id ?? ''}`,
        answer: (): void => {
            const id = create.mock.calls[0]?.[0].id ?? '';

            filed = {
                itemKind: REQUEST_ITEM_KIND,
                kind: 'item',
                name: 'HTTP request',
                path: `shop/${id}`,
                tags: [],
            };
            made.resolve(success(id));
        },
        refuse: (): void => {
            made.resolve(failure('fs-write', 'no'));
        },
    };
}

function shopWith(item: CollectionNode): CollectionNode[] {
    return [{ children: [item], kind: 'collection', name: 'shop', path: 'shop' }];
}

function openKinds(): string[] {
    return leavesOf(shellStore.getState().grid).flatMap((leaf) =>
        leaf.tabs.map(({ kind }) => kind),
    );
}

async function chooseOnRow(
    row: string,
    choice: string,
    menu: 'Add' | 'Row options' = 'Row options',
): Promise<void> {
    const line = await screen.findByRole('treeitem', { name: row });

    fireEvent.pointerDown(within(line).getByRole('button', { name: menu }), {
        button: 0,
        ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: choice }));
}

/** The body of the one tab open, as the grid draws it. */
function drawOpenTab(): void {
    const [tab] = leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);

    render(
        <TabProvider value={{ resource: tab?.resource ?? '', tabId: tab?.id ?? '' }}>
            <ItemTab />
        </TabProvider>,
        { wrapper: AppProviders },
    );
}

describe('what is asked of a request main has not filed yet', () => {
    let unregister: () => void;

    beforeEach(() => {
        vi.restoreAllMocks();
        TOLD.mockReset();
        collectionStore.getState().reset();
        collectionStore.getState().setNodes(SHOP, 'personal');
        requestsStore.getState().reset();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'personal' });
        unregister = render(
            <>
                <RequestItemKind />
                <CollectionsSection order={20}>
                    <CollectionRowAction id="request-examples" kind="item">
                        <RequestExampleRowActions />
                    </CollectionRowAction>
                </CollectionsSection>
            </>,
            { wrapper: AppProviders },
        ).unmount;
    });

    afterEach(() => {
        cleanup();
        unregister();
        collectionStore.getState().reset();
        shellStore.getState().reset();
    });

    async function newRequestThenExample() {
        const writeItem = vi
            .spyOn(window.mandor.collections, 'writeItem')
            .mockResolvedValue(success({}));

        render(<CollectionSidebar />, { wrapper: Window });
        await chooseOnRow('shop', 'HTTP request', 'Add');
        await chooseOnRow('HTTP request', 'New example');

        return writeItem;
    }

    it('keeps the new example until the request is on disk, then writes and opens it', async () => {
        const disk = heldCreate();
        const writeItem = await newRequestThenExample();

        expect(window.mandor.collections.readItem).not.toHaveBeenCalled();

        disk.answer();

        await waitFor(() => {
            expect(openKinds()).toContain('request-example');
        });
        expect(writeItem).toHaveBeenCalledTimes(1);
        expect(TOLD).not.toHaveBeenCalled();
    });

    it('opens its tab without a complaint, and reads it once it is on disk', async () => {
        const disk = heldCreate();

        render(<CollectionSidebar />, { wrapper: Window });
        await chooseOnRow('shop', 'HTTP request', 'Add');
        fireEvent.click(await screen.findByRole('treeitem', { name: 'HTTP request' }));

        expect(openKinds()).toEqual(['item']);
        expect(window.mandor.collections.readItem).not.toHaveBeenCalled();

        disk.answer();

        await waitFor(() => {
            expect(collectionStore.getState().pending).toEqual([]);
        });
        expect(TOLD).not.toHaveBeenCalled();
    });

    it('offers Send once the request is on disk, and sends it from there', async () => {
        const disk = heldCreate();
        const send = vi
            .spyOn(syncBridge.request, 'send')
            .mockResolvedValue(failure('request-aborted', ''));

        render(<CollectionSidebar />, { wrapper: Window });
        await chooseOnRow('shop', 'HTTP request', 'Add');
        fireEvent.click(await screen.findByRole('treeitem', { name: 'HTTP request' }));
        drawOpenTab();

        expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
        disk.answer();
        fireEvent.click(await screen.findByRole('button', { name: 'Send' }));

        await waitFor(() => {
            expect(send).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    itemPath: disk.path(),
                    workspaceId: 'personal',
                }),
            );
        });
        expect(TOLD).not.toHaveBeenCalled();
    });

    /** Both rewrite the file of the request: at once, one of them would be lost. */
    it('saves a request only once the rename on its way is answered', async () => {
        const renamed = Promise.withResolvers<Result<Record<string, never>>>();
        const renameItem = vi
            .spyOn(window.mandor.collections, 'renameItem')
            .mockReturnValue(renamed.promise);
        const writeItem = vi
            .spyOn(window.mandor.collections, 'writeItem')
            .mockResolvedValue(success({}));
        const resource = itemResource('Local', 'personal', 'shop/pedido');
        const node: CollectionNode = {
            itemKind: REQUEST_ITEM_KIND,
            kind: 'item',
            name: 'pedido',
            path: 'shop/pedido',
            tags: [],
        };

        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success(shopWith(node)));
        collectionStore.getState().setNodes(shopWith(node), 'personal');
        requestsStore.getState().setRequest(resource, httpItem({ name: 'pedido' }));
        editRequest(resource, { ...httpItem({ name: 'pedido' }), url: 'https://api.test' });

        const renaming = renameCollectionNode('personal', node, 'otro');

        await waitFor(() => {
            expect(renameItem).toHaveBeenCalled();
        });

        const saving = saveRequest(resource);

        expect(writeItem).not.toHaveBeenCalled();
        renamed.resolve(success({}));

        await expect(saving).resolves.toBeNull();
        await renaming;
        expect(writeItem).toHaveBeenCalledTimes(1);
    });

    it('writes nothing and says it once when main refuses the request', async () => {
        const disk = heldCreate();
        const writeItem = await newRequestThenExample();

        disk.refuse();

        await waitFor(() => {
            expect(screen.queryByRole('treeitem', { name: 'HTTP request' })).toBeNull();
        });
        await waitFor(() => {
            expect(collectionStore.getState().pending).toEqual([]);
        });
        expect(window.mandor.collections.readItem).not.toHaveBeenCalled();
        expect(writeItem).not.toHaveBeenCalled();
        // The refusal of the create is the tree's to say; the example adds no second notice.
        expect(collectionStore.getState().error).toBe('fs-write');
        expect(TOLD).not.toHaveBeenCalled();
    });
});
