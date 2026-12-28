import type { ConflictSummary } from '@mandor/ipc';
import { selectActiveTabId, shellStore, TabProvider } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DocsSidebar } from '../src/components/sidebar/DocsSidebar.js';
import { DocTabMark } from '../src/components/tab/DocTabMark.js';
import { docsStore } from '../src/docs-store.js';
import { docEntity } from '../src/lib/doc-entity.js';

import { AppProviders } from './support/app-providers.js';
import { docNode } from './support/doc-tree.js';

const CLASH: ConflictSummary = {
    at: '2026-10-07T10:00:00.000Z',
    entity: docEntity('events', 'readme.md'),
    id: 'aaaaaaaaaaaaaaaa',
    name: 'readme',
    open: 1,
    place: {},
    sections: ['content'],
    source: 'merge',
};

beforeEach(() => {
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'events' });
    docsStore.getState().setTree([docNode('readme.md', 'readme')]);
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

function setClashes(conflicts: ConflictSummary[]): void {
    act(() => {
        shellStore.getState().setConflicts(conflicts);
    });
}

describe('a doc whose changes clash', () => {
    it('wears the mark on its row while it clashes', () => {
        render(<DocsSidebar />, { wrapper: AppProviders });

        expect(screen.queryByRole('img', { name: 'Has a conflict' })).toBeNull();

        setClashes([CLASH]);

        expect(screen.getByRole('img', { name: 'Has a conflict' })).toBeVisible();
    });

    it('offers going to the clash from the menu of its row', async () => {
        render(<DocsSidebar />, { wrapper: AppProviders });
        setClashes([CLASH]);
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Row options' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Resolve conflict' }));

        expect(selectActiveTabId(shellStore.getState())).toBe('conflicts');
        expect(shellStore.getState().shownConflict).toBe(CLASH.id);
    });

    it('wears the same mark on its tab', () => {
        const resource = 'mandor://local-apis/events/doc/readme.md';

        render(
            <TabProvider value={{ resource, tabId: 'doc-1' }}>
                <DocTabMark />
            </TabProvider>,
            { wrapper: AppProviders },
        );
        setClashes([CLASH]);

        expect(screen.getByRole('img', { name: 'Has a conflict' })).toBeVisible();
    });
});
