import { BracesIcon, DocIcon } from '@mandor/icons';
import { leavesOf, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import {
    bridge,
    selectTabs,
    shellStore,
    tabKind,
    TabProvider,
    selectOpenResources,
} from '@mandor/shell';
import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FolderTab } from '../src/components/folder/FolderTab.js';
import { FOLDER_TAB_KIND } from '../src/folder-section-declarations.js';
import { blankItemTabs } from '../src/lib/blank-item-tabs.js';
import { folderTitle } from '../src/lib/folder-title.js';
import { moveItemTabs } from '../src/lib/move-item-tabs.js';
import { folderTabId, openFolderTab } from '../src/lib/open-folder-tab.js';
import {
    collectionStore,
    folderPartsOf,
    folderResource,
    FolderSection,
    FolderSectionBody,
    FolderTabKind,
} from '../src/index.js';

import { AppProviders } from './support/app-providers.js';

const PEDIDOS: CollectionNode = {
    kind: 'collection',
    name: 'Pedidos',
    path: 'pedidos',
    children: [{ kind: 'folder', name: 'Altas', path: 'pedidos/altas', children: [] }],
};
const TREE: CollectionNode[] = [PEDIDOS];
const ALTAS = folderResource('Local APIs', 'events', 'pedidos/altas');

let unregister: () => void = () => undefined;

beforeEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    collectionStore.getState().setNodes(TREE, 'events');
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success(TREE));
    unregister = render(<FolderTabKind />).unmount;
});

afterEach(() => {
    cleanup();
    unregister();
    shellStore.getState().reset();
    collectionStore.getState().reset();
});

function Sections() {
    return (
        <>
            <FolderSection icon={DocIcon} id="docs" label="Docs">
                <FolderSectionBody>
                    <p>the docs</p>
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={BracesIcon} id="variables" label="Variables">
                <FolderSectionBody>
                    <p>the variables</p>
                </FolderSectionBody>
            </FolderSection>
        </>
    );
}

function showTab(resource = ALTAS, tabId = folderTabId('events', 'pedidos/altas')): void {
    render(
        <>
            <Sections />
            <TabProvider value={{ resource, tabId }}>
                <FolderTab />
            </TabProvider>
        </>,
        { wrapper: AppProviders },
    );
}

describe('the resource of the tab of a folder', () => {
    it('names the group of the tree and reads back as it', () => {
        expect(folderPartsOf(ALTAS)).toEqual({ path: 'pedidos/altas', workspaceId: 'events' });
        expect(folderPartsOf('mandor://local-apis/events/item/pedidos/x')).toBeNull();
    });
});

describe('the kind of tab of a folder', () => {
    it('is titled by the name of its node, and by nothing once the node is gone', () => {
        expect(tabKind(FOLDER_TAB_KIND)?.title(ALTAS, translatorIn())).toBe('Altas');
        expect(folderTitle(folderResource('Local APIs', 'events', 'pedidos/nadie'))).toBe('');
        expect(folderTitle('mandor://local-apis/events/item/pedidos/x')).toBe('');
        expect(tabKind(FOLDER_TAB_KIND)?.section).toBe('collections');
    });

    it('opens one tab per group, and brings it forward with the section asked for', () => {
        openFolderTab('events', 'pedidos/altas');
        openFolderTab('events', 'pedidos/altas', 'variables');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([ALTAS]);
        // By what the tab shows, which is what the session saves.
        expect(shellStore.getState().sections[ALTAS]).toBe('variables');
    });
});

describe('opening a folder beside', () => {
    it('splits the window for it, and only shows the tab it already has', () => {
        openFolderTab('events', 'pedidos');
        openFolderTab('events', 'pedidos/altas', 'variables', { aside: true });
        openFolderTab('events', 'pedidos', undefined, { aside: true });

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(2);
        expect(selectOpenResources(shellStore.getState())).toHaveLength(2);
    });
});

describe('the tab of a folder', () => {
    it('shows the sections the app declared, the first in sight, and changes on a click', () => {
        showTab();

        expect(screen.getByText('the docs')).toBeVisible();

        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Variables' }));

        expect(screen.getByText('the variables')).toBeVisible();
        expect(shellStore.getState().sections[ALTAS]).toBe('variables');
    });

    it('opens on the section picked in another of its kind, collections apart from folders', () => {
        const orders = folderResource('Local APIs', 'events', 'pedidos');

        showTab(orders);
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Variables' }));
        cleanup();
        showTab();

        expect(screen.getByText('the docs')).toBeVisible();

        cleanup();
        shellStore.getState().closeOrigin();
        shellStore.setState({ lastSections: { folder: 'variables' } });
        showTab();

        expect(screen.getByText('the variables')).toBeVisible();
    });

    /** The bar of the tab adds what the row of the folder adds, and shows the row it goes to. */
    it('adds inside its folder, opening the lateral on it (FolderTabAdd)', async () => {
        const create = vi
            .spyOn(bridge.collections, 'create')
            .mockResolvedValue(success('pedidos/altas/new-folder'));

        showTab();
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Add' }), {
            button: 0,
            ctrlKey: false,
        });
        const line = await screen.findByRole('menuitem', { name: 'Folder' });

        await act(async () => {
            fireEvent.click(line);
            await Promise.resolve();
        });

        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ parent: 'pedidos/altas', name: 'New folder' }),
        );
        expect(shellStore.getState().revealing).toBe(ALTAS);
    });

    it('stays open and says so once its group is gone', () => {
        showTab(folderResource('Local APIs', 'events', 'pedidos/nadie'));

        expect(screen.getByRole('status', { name: 'This folder is gone' })).toHaveTextContent(
            'Something outside this window deleted or moved it.',
        );
    });

    /** A session restored into a cold window has not read the tree: nothing is known to be gone. */
    it('says nothing of a group while the tree has not landed', () => {
        collectionStore.getState().setNodes([]);
        showTab();

        expect(screen.queryByText('This folder is gone')).toBeNull();
    });

    it('says it has no sections when the app declared none', () => {
        render(
            <TabProvider value={{ resource: ALTAS, tabId: 'folder-x' }}>
                <FolderTab />
            </TabProvider>,
            { wrapper: AppProviders },
        );

        expect(screen.getByText('This folder has no sections')).toBeInTheDocument();
    });

    it('refuses a body written outside its section', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        expect(() =>
            render(
                <FolderSectionBody>
                    <p>lost</p>
                </FolderSectionBody>,
            ),
        ).toThrow('A folder section body is declared inside a FolderSection.');
    });
});

describe('the tab of a folder that moves or goes', () => {
    it('follows its group, and the groups under it, to where they went', () => {
        openFolderTab('events', 'pedidos');
        openFolderTab('events', 'pedidos/altas');
        act(() => {
            moveItemTabs('events', PEDIDOS, 'compras');
        });

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            folderResource('Local APIs', 'events', 'compras'),
            folderResource('Local APIs', 'events', 'compras/altas'),
        ]);
    });

    it('stays open when its group is deleted', () => {
        openFolderTab('events', 'pedidos/altas');
        act(() => {
            blankItemTabs('events', PEDIDOS);
        });

        expect(selectTabs(shellStore.getState())).toHaveLength(1);
    });
});
