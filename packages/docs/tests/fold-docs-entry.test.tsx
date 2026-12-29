import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FoldDocsEntry } from '../src/components/sidebar/FoldDocsEntry.js';

import { AppProviders } from './support/app-providers.js';

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the entry that closes every folder of the documents', () => {
    it('closes them, and leaves the other trees as they were', () => {
        shellStore.getState().changeOpenFolders('events', 'docs', () => ['guides']);
        shellStore.getState().changeOpenFolders('events', 'collections', () => ['pedidos']);
        render(<FoldDocsEntry />, { wrapper: AppProviders });

        fireEvent.click(screen.getByRole('button', { name: 'Collapse documents' }));

        expect(shellStore.getState().openFolders['events']).toEqual({
            docs: [],
            collections: ['pedidos'],
        });
    });
});
