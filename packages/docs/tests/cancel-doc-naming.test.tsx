import { success } from '@mandor/ipc';
import { bridge, selectOpenResources, shellStore, Sidebar } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocsSection, WorkspaceDocs } from '../src/index.js';
import { docsStore } from '../src/docs-store.js';

import { AppProviders } from './support/app-providers.js';
import { docNode } from './support/doc-tree.js';

const README = docNode('readme.md', 'readme');

/** The doc the button made, under the name the window drew for it. */
let born = '';

function bornResource(): string {
    return `mandor://local-apis/events/doc/${born}`;
}

function renderDocs(): void {
    render(
        <>
            <WorkspaceDocs />
            <DocsSection order={10} />
            <Sidebar />
        </>,
        { wrapper: AppProviders },
    );
}

/** Makes a doc from the button of the section, and hands back the field that names it. */
async function makeDoc(): Promise<HTMLElement> {
    const list = vi.mocked(bridge.doc.list);

    vi.spyOn(bridge.doc, 'create').mockImplementation(({ name = '', title }) => {
        born = name;
        list.mockResolvedValue(success([README, docNode(name, title)]));

        return Promise.resolve(success(name));
    });
    renderDocs();
    await screen.findByRole('treeitem', { name: 'readme' });
    fireEvent.click(screen.getByRole('button', { name: 'New doc' }));

    return screen.findByRole('textbox', { name: 'New name' });
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    // The section ships folded.
    shellStore.getState().setPanels({ collapsedSections: [] });
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    vi.spyOn(bridge.doc, 'list').mockResolvedValue(success([README]));
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    shellStore.getState().reset();
});

/** What cancel-doc-naming does with a doc whose name field is the first one it ever had. */
describe('Escape on the name of a doc just made', () => {
    it('takes the doc back and closes the tab it opened', async () => {
        const remove = vi.spyOn(bridge.doc, 'delete').mockImplementation(() => {
            vi.mocked(bridge.doc.list).mockResolvedValue(success([README]));

            return Promise.resolve(success({}));
        });
        const field = await makeDoc();

        expect(selectOpenResources(shellStore.getState())).toContain(bornResource());

        fireEvent.keyDown(field, { key: 'Escape' });

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({ name: born, workspaceId: 'events' });
        });
        await waitFor(() => {
            expect(screen.queryByRole('treeitem', { name: 'New doc' })).toBeNull();
        });
        expect(selectOpenResources(shellStore.getState())).not.toContain(bornResource());
    });

    it('keeps it, and its tab, when the focus leaves the field instead', async () => {
        const remove = vi.spyOn(bridge.doc, 'delete').mockResolvedValue(success({}));
        const field = await makeDoc();

        vi.spyOn(bridge.doc, 'rename').mockResolvedValue(success({}));
        act(() => {
            field.blur();
        });

        expect(await screen.findByRole('treeitem', { name: 'New doc' })).toBeVisible();
        expect(selectOpenResources(shellStore.getState())).toContain(bornResource());
        expect(remove).not.toHaveBeenCalled();
    });
});
