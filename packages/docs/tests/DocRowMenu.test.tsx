import type { DocNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DocsSidebar } from '../src/components/sidebar/DocsSidebar.js';
import { docsStore } from '../src/docs-store.js';

import { AppProviders } from './support/app-providers.js';
import { docNode } from './support/doc-tree.js';

/** The tree of one line, which is how a row is drawn: it reads where it stands from the tree. */
function row(node: DocNode = docNode('readme.md', 'readme')): void {
    docsStore.getState().setTree([node]);
    render(<DocsSidebar />, { wrapper: AppProviders });
}

function openMenu(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Row options' }), {
        button: 0,
        ctrlKey: false,
    });
}

beforeEach(() => {
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();

    shellStore.getState().reset();
});

describe('what a row of the list offers', () => {
    it('offers renaming and deleting', async () => {
        row();
        openMenu();

        expect(await screen.findByRole('menuitem', { name: 'Rename' })).toBeVisible();
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Pin',
            'Rename',
            'Delete',
        ]);
    });

    it('asks before deleting the doc of the row', async () => {
        row();
        openMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

        expect(docsStore.getState().deleting).toEqual(['readme.md']);
    });

    it('puts the field on the row it was opened from', async () => {
        row();
        openMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));

        expect(docsStore.getState().renaming).toBe('readme.md');
    });

    it('says a doc nothing could be read from has no name', () => {
        row(docNode('enorme.md', ''));

        expect(screen.getByRole('treeitem', { name: /Untitled/u })).toBeInTheDocument();
    });
});
