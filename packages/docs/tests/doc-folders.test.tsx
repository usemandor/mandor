// The tree of the docs with folders in it, as the lateral draws it. Reaches `DocTree`,
// `NewDocFolder`, `create-doc-folder`, `doc-lines`, `doc-nodes`, `delete-doc-question`,
// `show-doc-line`, `activate-doc-line`, `place-docs`, `doc-line-of`, `useDocSteps`,
// `useDocRenameKey`, `useFollowedDocLine`, `useRevealedDocLine` and `useDocDrag`.

import { failure, success, type Empty, type Result } from '@mandor/ipc';
import { bridge, selectOpenResources, shellStore, Sidebar } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocsSection, WorkspaceDocs } from '../src/index.js';
import { docsStore } from '../src/docs-store.js';
import { docTree } from '../src/lib/doc-tree.js';

import { AppProviders } from './support/app-providers.js';
import { docNode, folderNode } from './support/doc-tree.js';

const INTRO = docNode('intro.md', 'Intro');
const SETUP = docNode('setup.md', 'Setup', 'guides');
const GUIDES = folderNode('guides', 'Guides', [SETUP]);
const TREE = [GUIDES, INTRO];

function row(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

function drawn(): string[] {
    return screen.getAllByRole('treeitem').map((item) => item.textContent);
}

/** The disk lists whatever folder the window made, under the id it drew. */
function listsWhatWasMade(): void {
    const create = vi.spyOn(bridge.doc, 'createFolder').mockResolvedValue(success({}));

    vi.mocked(bridge.doc.list).mockImplementation(() => {
        const made = create.mock.calls.map(([request]) => folderNode(request.id, request.name));

        return Promise.resolve(success([...TREE, ...made]));
    });
}

/** Focus moves the tree's own state, so it lands inside act. */
function focus(name: string): HTMLElement {
    const line = row(name);

    act(() => {
        line.focus();
    });

    return line;
}

function altRight(line: HTMLElement): void {
    fireEvent.keyDown(line, { altKey: true, code: 'ArrowRight', key: 'ArrowRight' });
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

    await screen.findByRole('treeitem', { name: 'Intro' });
}

async function openMenu(name: string, menu: 'Add' | 'Row options' = 'Row options'): Promise<void> {
    const button = within(row(name)).getByRole('button', { name: menu });

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    await screen.findByRole('menu');
}

async function choose(item: string): Promise<void> {
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    // The section ships folded.
    shellStore.getState().setPanels({ collapsedSections: [] });
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docTree.fold('events', 'guides', false);
    vi.spyOn(bridge.doc, 'list').mockResolvedValue(success(TREE));
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    shellStore.getState().reset();
});

describe('the folders of the docs', () => {
    it('draws what a folder holds under it, and hides it once the folder is pressed', async () => {
        await renderDocs();

        expect(drawn()).toEqual(['Guides', 'Setup', 'Intro']);

        fireEvent.click(row('Guides'));

        expect(drawn()).toEqual(['Guides', 'Intro']);
        expect(row('Guides')).toHaveAttribute('aria-expanded', 'false');
    });

    it('makes a folder from the header of the section and names it in place', async () => {
        await renderDocs();
        listsWhatWasMade();
        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));

        expect(await screen.findByRole('textbox', { name: 'New name' })).toHaveTextContent(
            'New folder',
        );
        await waitFor(() => {
            expect(bridge.doc.createFolder).toHaveBeenCalledWith(
                expect.objectContaining({ workspaceId: 'events', parent: '', name: 'New folder' }),
            );
        });
    });

    it('takes a folder just made back on Escape', async () => {
        const remove = vi.spyOn(bridge.doc, 'deleteFolder').mockResolvedValue(success({}));

        await renderDocs();
        listsWhatWasMade();
        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
        fireEvent.keyDown(await screen.findByRole('textbox', { name: 'New name' }), {
            key: 'Escape',
        });

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({
                workspaceId: 'events',
                folder: vi.mocked(bridge.doc.createFolder).mock.calls[0]?.[0].id,
            });
        });
    });

    it('adds a folder inside a folder, from the row of it (DocRowAdd)', async () => {
        await renderDocs();
        listsWhatWasMade();
        await openMenu('Guides', 'Add');
        await choose('Folder');

        await waitFor(() => {
            expect(bridge.doc.createFolder).toHaveBeenCalledWith(
                expect.objectContaining({ parent: 'guides', name: 'New folder' }),
            );
        });
    });

    it('offers what goes inside a folder, and makes a doc there', async () => {
        const create = vi.spyOn(bridge.doc, 'create').mockResolvedValue(success('x.md'));

        await renderDocs();
        await openMenu('Guides', 'Add');

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Document',
            'Folder',
        ]);

        await choose('Document');

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith(
                expect.objectContaining({ folder: 'guides', title: 'New doc' }),
            );
        });
    });

    it('renames a folder by its path, from the key of renaming', async () => {
        const rename = vi.spyOn(bridge.doc, 'renameFolder').mockResolvedValue(success({}));

        await renderDocs();
        fireEvent.keyDown(focus('Guides'), { code: 'F2', key: 'F2' });

        const field = await screen.findByRole('textbox', { name: 'New name' });

        field.textContent = 'Manuals';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        await waitFor(() => {
            expect(rename).toHaveBeenCalledWith({
                workspaceId: 'events',
                folder: 'guides',
                name: 'Manuals',
            });
        });
    });

    it('says what a folder holds before deleting it, and lets go of its texts', async () => {
        const remove = vi.spyOn(bridge.doc, 'deleteFolder').mockResolvedValue(success({}));
        const setup = 'mandor://local-apis/events/doc/setup.md';

        await renderDocs();
        docsStore.getState().setText(setup, '# Setup');
        await openMenu('Guides');
        await choose('Delete');

        expect(screen.getByRole('alertdialog')).toHaveTextContent('1');
        expect(screen.getByRole('alertdialog')).toHaveTextContent('Guides');

        vi.mocked(bridge.doc.list).mockResolvedValue(success([INTRO]));
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(docsStore.getState().texts[setup]).toBeUndefined();
        });
        expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', folder: 'guides' });
        expect(drawn()).toEqual(['Intro']);
    });
});

describe('moving the docs with the keys', () => {
    it('puts a doc in the folder over it at once, and back if disk refuses', async () => {
        const { promise, resolve } = Promise.withResolvers<Result<Empty>>();
        const move = vi.spyOn(bridge.doc, 'move').mockReturnValue(promise);

        await renderDocs();
        altRight(focus('Intro'));

        expect(row('Intro')).toHaveAttribute('aria-level', '2');
        await waitFor(() => {
            expect(move).toHaveBeenCalledWith({
                workspaceId: 'events',
                from: 'intro.md',
                parent: 'guides',
                before: null,
            });
        });

        await act(async () => {
            resolve(failure('fs-write', 'no'));
            await promise;
        });

        await waitFor(() => {
            expect(row('Intro')).toHaveAttribute('aria-level', '1');
        });
        expect(docsStore.getState().pending).toEqual([]);
    });

    it('keeps the tab of a doc it moves', async () => {
        const resource = 'mandor://local-apis/events/doc/intro.md';

        vi.spyOn(bridge.doc, 'move').mockResolvedValue(success({}));
        vi.spyOn(bridge.doc, 'read').mockResolvedValue(success('# Intro'));
        await renderDocs();
        fireEvent.click(row('Intro'));
        vi.mocked(bridge.doc.list).mockResolvedValue(
            success([
                folderNode('guides', 'Guides', [SETUP, docNode('intro.md', 'Intro', 'guides')]),
            ]),
        );
        altRight(focus('Intro'));

        await waitFor(() => {
            expect(docsStore.getState().pending).toEqual([]);
        });
        expect(selectOpenResources(shellStore.getState())).toContain(resource);
        expect(row('Intro')).toHaveAttribute('aria-selected', 'true');
    });
});

describe('a doc inside a closed folder', () => {
    it('opens the folders over it when its tab comes forward', async () => {
        await renderDocs();
        fireEvent.click(row('Guides'));

        act(() => {
            shellStore.getState().setRevealing('mandor://local-apis/events/doc/setup.md');
        });

        expect(await screen.findByRole('treeitem', { name: 'Setup' })).toHaveFocus();
    });

    it('can be dragged, as every row of the tree can', async () => {
        await renderDocs();

        await waitFor(() => {
            expect(row('Intro').closest('[data-part="filed-row"]')).toHaveAttribute(
                'draggable',
                'true',
            );
        });
    });
});
