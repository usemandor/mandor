import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FoldModelsEntry } from '../src/components/sidebar/FoldModelsEntry.js';

import { AppProviders } from './support/app-providers.js';

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the entry that closes every folder of the models', () => {
    it('closes them, and leaves the other trees as they were', () => {
        shellStore.getState().changeOpenFolders('events', 'models', () => ['shared']);
        shellStore.getState().changeOpenFolders('events', 'collections', () => ['pedidos']);
        render(<FoldModelsEntry />, { wrapper: AppProviders });

        fireEvent.click(screen.getByRole('button', { name: 'Collapse models' }));

        expect(shellStore.getState().openFolders['events']).toEqual({
            models: [],
            collections: ['pedidos'],
        });
    });
});
