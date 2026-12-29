import { success } from '@mandor/ipc';
import { bridge, shellStore, Sidebar, useDrawnFiled, WorkspacePins } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocsSection, WorkspaceDocs } from '../src/index.js';
import { docsStore } from '../src/docs-store.js';
import { docPinKey } from '../src/lib/doc-pins.js';
import { docTree } from '../src/lib/doc-tree.js';

import { AppProviders } from './support/app-providers.js';
import { docNode, folderNode } from './support/doc-tree.js';

/** As the disk has them: what is pinned stands last in its level. */
const SETUP = docNode('setup.md', 'Setup', 'guides');
const USAGE = docNode('usage.md', 'Usage', 'guides');
const GUIDES = folderNode('guides', 'Guides', [SETUP, USAGE]);
const INTRO = docNode('intro.md', 'Intro');
const NOTES = docNode('notes.md', 'Notes');
const TREE = [INTRO, GUIDES, NOTES];

function Drawn() {
    return (
        <output aria-label="drawn">
            {useDrawnFiled(docTree)
                .map((node) => node.title)
                .join(' ')}
        </output>
    );
}

function rows(): string[] {
    return screen.getAllByRole('treeitem').map((row) => row.textContent);
}

async function renderDocs(): Promise<void> {
    render(
        <>
            <WorkspaceDocs />
            <WorkspacePins />
            <DocsSection order={10} />
            <Sidebar />
            <Drawn />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findByRole('treeitem', { name: /Intro/u });
    await act(() => Promise.resolve());
}

async function openMenu(name: RegExp): Promise<void> {
    const row = screen.getByRole('treeitem', { name });
    const button = within(row).getByRole('button', { name: 'Row options' });

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    await screen.findByRole('menu');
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
    vi.spyOn(bridge.pins, 'load').mockResolvedValue(
        success({ collections: [], docs: ['notes.md', 'usage.md'], models: [] }),
    );
});

afterEach(() => {
    cleanup();

    shellStore.getState().reset();
});

describe('pinned docs', () => {
    it('are drawn on top of their own level and marked', async () => {
        await renderDocs();

        expect(rows()).toEqual(['Notes', 'Intro', 'Guides', 'Usage', 'Setup']);
        expect(screen.getByRole('status', { name: 'drawn' })).toHaveTextContent(
            'Notes Intro Guides',
        );
        expect(screen.getAllByRole('img', { name: 'Pinned' })).toHaveLength(2);
        expect(docTree.drawn().map((node) => node.path)).toEqual([
            'notes.md',
            'intro.md',
            'guides',
        ]);
    });

    it('are pinned by the id of a folder and the file of a doc, never by a copy', () => {
        expect(docPinKey(GUIDES)).toBe('guides');
        expect(docPinKey(SETUP)).toBe('setup.md');
        expect(docPinKey({ ...SETUP, kind: 'doc', name: 'setup.md', duplicate: true })).toBeNull();
    });

    it('pin a folder from the menu of its row', async () => {
        const set = vi.spyOn(bridge.pins, 'set').mockResolvedValue(success({}));

        await renderDocs();
        await openMenu(/Guides/u);
        await act(() => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }));

            return Promise.resolve();
        });

        expect(set).toHaveBeenCalledWith({
            workspaceId: 'events',
            area: 'docs',
            key: 'guides',
            pinned: true,
        });
        expect(rows()).toEqual(['Guides', 'Usage', 'Setup', 'Notes', 'Intro']);
    });

    it('take a drop on the pins to the closest gap of the rest', async () => {
        const move = vi.spyOn(bridge.doc, 'move').mockResolvedValue(success({}));

        await renderDocs();
        await act(() => {
            docTree.placeDrawn('events', [GUIDES], { parent: '', before: 'notes.md' });

            return Promise.resolve();
        });

        // Drawn Notes Intro Guides: over the pin is over Intro for one that is not pinned.
        await vi.waitFor(() => {
            expect(move).toHaveBeenCalledWith(
                expect.objectContaining({ from: 'guides', before: 'intro.md' }),
            );
        });
    });

    it('move among their group with the keys', async () => {
        const move = vi.spyOn(bridge.doc, 'move').mockResolvedValue(success({}));

        await renderDocs();

        const row = screen.getByRole('treeitem', { name: /Intro/u });

        await act(() => {
            row.focus();
            fireEvent.keyDown(row, { altKey: true, code: 'ArrowUp', key: 'ArrowUp' });

            return Promise.resolve();
        });

        expect(move).not.toHaveBeenCalled();
    });

    it('are read again once one is deleted, so its pin goes with it', async () => {
        vi.spyOn(bridge.doc, 'delete').mockResolvedValue(success({}));

        await renderDocs();

        const read = vi.mocked(bridge.pins.load).mock.calls.length;

        await openMenu(/Notes/u);
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(vi.mocked(bridge.pins.load).mock.calls.length).toBeGreaterThan(read);
        });
    });
});
