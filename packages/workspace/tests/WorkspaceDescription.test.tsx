import { MessagesProvider } from '@mandor/i18n';
import { shellStore } from '@mandor/shell';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { WorkspaceDescription } from '../src/components/panel/WorkspaceDescription.js';

function Wrapper({ children }: { children: ReactNode }) {
    return <MessagesProvider preferences={{ language: 'en' }}>{children}</MessagesProvider>;
}

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();
    shellStore.getState().reset();
});

describe('the sentence of the workspaces page', () => {
    it('names the origin whose projects the page lists', () => {
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local' });

        render(<WorkspaceDescription />, { wrapper: Wrapper });

        expect(screen.getByText('The projects in Local and when each last changed.')).toBeVisible();
    });

    it('says nothing between one origin and the next', () => {
        render(<WorkspaceDescription />, { wrapper: Wrapper });

        expect(screen.queryByText(/The projects in/u)).toBeNull();
    });
});
