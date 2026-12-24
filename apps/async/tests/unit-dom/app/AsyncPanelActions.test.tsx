import { shellStore } from '@mandor/shell';
import { WorkspacePanel, workspacesStore } from '@mandor/workspace';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AsyncPanelActions } from '../../../src/renderer/app/AsyncPanelActions.js';

import { AppProviders } from '../support/app-providers.js';

function page(added: ReactNode) {
    return (
        <AppProviders>
            {added}
            <WorkspacePanel />
        </AppProviders>
    );
}

/** The lines of the menu of the open workspace, which its row carries. */
function openRowLines(): (string | null)[] {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Workspace options' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });

    return screen.getAllByRole('menuitem').map((line) => line.textContent);
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local' });
    shellStore.getState().setActiveWorkspace('personal');
    workspacesStore
        .getState()
        .setWorkspaces([
            { id: 'personal', kind: 'async', name: 'Personal', contents: null, modifiedAt: null },
        ]);
});

afterEach(() => {
    cleanup();
    workspacesStore.getState().setWorkspaces([]);
});

describe('the actions Async adds to the workspaces page', () => {
    it('put the lines of the open workspace on its row menu, and take them back with them', () => {
        const view = render(page(<AsyncPanelActions />));

        // The variables of the workspace are gone: the globals live with the environments.
        expect(openRowLines()).toEqual(['Authentication', 'Export', 'Rename', 'Delete']);

        view.rerender(page(null));

        expect(screen.queryByRole('menuitem', { name: 'Authentication' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Export' })).toBeNull();
    });

    it('add the import that makes a workspace to the head of the page', () => {
        const view = render(page(<AsyncPanelActions />));

        expect(screen.getByRole('button', { name: 'Import a workspace' })).toBeVisible();

        // The actions load their state as they stand: leaving first keeps the update inside act.
        view.rerender(page(null));
    });
});
