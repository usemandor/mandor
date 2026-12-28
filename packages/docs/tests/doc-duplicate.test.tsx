// Two files of one name in two folders: the tree shows both, says which one is a copy and acts on
// the file of the row. Reaches `DocRow`, `DocRowMenu`, `activate-doc-line` and `delete-doc`.

import { success } from '@mandor/ipc';
import type { DocNode } from '@mandor/schema';
import { bridge, selectOpenResources, shellStore, Sidebar } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocsSection, WorkspaceDocs } from '../src/index.js';
import { docsStore } from '../src/docs-store.js';
import { docTree } from '../src/lib/doc-tree.js';

import { AppProviders } from './support/app-providers.js';
import { docNode, folderNode } from './support/doc-tree.js';

const REASON = 'Another document uses the same file name';
const RESOURCE = 'mandor://local-apis/events/doc/x.md';
const COPY: DocNode = {
    kind: 'doc',
    path: 'alfa/x.md',
    name: 'x.md',
    title: 'Copy',
    duplicate: true,
};
const TREE = [
    folderNode('alfa', 'Alfa', [COPY]),
    folderNode('zeta', 'Zeta', [docNode('x.md', 'Owner', 'zeta')]),
];

function row(name: RegExp): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

async function renderDocs(): Promise<void> {
    render(
        <>
            <WorkspaceDocs />
            <DocsSection order={10} />
            <Sidebar />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findByRole('treeitem', { name: /Owner/u });
}

async function openMenu(name: RegExp): Promise<void> {
    const button = row(name).querySelector('button[aria-haspopup="menu"]');

    fireEvent.pointerDown(button ?? row(name), { button: 0, ctrlKey: false });
    await screen.findByRole('menu');
}

async function deleteRow(name: RegExp): Promise<void> {
    await openMenu(name);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    // The section ships folded.
    shellStore.getState().setPanels({ collapsedSections: [] });
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docTree.fold('events', 'alfa', false);
    docTree.fold('events', 'zeta', false);
    vi.spyOn(bridge.doc, 'list').mockResolvedValue(success(TREE));
});

afterEach(() => {
    cleanup();

    shellStore.getState().reset();
});

describe('a file name two docs hold', () => {
    it('shows both and says on the copy why it is one', async () => {
        await renderDocs();

        expect(within(row(/Copy/u)).getByRole('img', { name: REASON })).toBeVisible();
        expect(within(row(/Owner/u)).queryByRole('img', { name: REASON })).toBeNull();
    });

    it('opens nothing from the copy, whose name reads the other file', async () => {
        await renderDocs();

        fireEvent.doubleClick(row(/Copy/u));
        fireEvent.click(row(/Copy/u));

        expect(selectOpenResources(shellStore.getState())).toEqual([]);

        fireEvent.click(row(/Owner/u));

        expect(selectOpenResources(shellStore.getState())).toContain(RESOURCE);
    });

    it('offers only deleting on the copy, and no field to rename it', async () => {
        await renderDocs();
        fireEvent.keyDown(row(/Copy/u), { code: 'F2', key: 'F2' });

        expect(screen.queryByRole('textbox', { name: 'New name' })).toBeNull();

        await openMenu(/Copy/u);

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Delete']);
    });

    it('deletes the file of the row and leaves the text of the other', async () => {
        const remove = vi.spyOn(bridge.doc, 'delete').mockResolvedValue(success({}));

        await renderDocs();
        docsStore.getState().setText(RESOURCE, '# Owner');
        await deleteRow(/Copy/u);
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(docsStore.getState().pending).toEqual([]);
        });
        expect(remove).toHaveBeenCalledWith({
            workspaceId: 'events',
            name: 'x.md',
            folder: 'alfa',
        });
        expect(docsStore.getState().texts[RESOURCE]).toBe('# Owner');
    });

    it('counts the copy when its folder is deleted, and keeps the other open', async () => {
        vi.spyOn(bridge.doc, 'deleteFolder').mockResolvedValue(success({}));

        await renderDocs();
        fireEvent.click(row(/Owner/u));
        await deleteRow(/^Alfa/u);

        expect(screen.getByRole('alertdialog')).toHaveTextContent('the 1 doc');

        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(docsStore.getState().pending).toEqual([]);
        });
        expect(selectOpenResources(shellStore.getState())).toContain(RESOURCE);
    });
});
