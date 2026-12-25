import { shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ImportDialogAction } from '../../src/import/components/dialog/ImportDialogAction.js';

import { AppProviders } from '../support/providers.js';

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();
    shellStore.getState().reset();
});

describe('the import action', () => {
    it('is an icon named for the workspace on the workspace scope, and it opens the dialog', async () => {
        render(<ImportDialogAction formats={['AsyncAPI']} scope="workspace" />, {
            wrapper: AppProviders,
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Import a workspace' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('dialog', { name: 'Import' })).toBeVisible();
    });

    it('is an icon on the collection scope, and it opens the same dialog', async () => {
        shellStore.getState().setActiveWorkspace('personal');
        render(<ImportDialogAction formats={['AsyncAPI']} scope="collection" />, {
            wrapper: AppProviders,
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Import a document' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('dialog', { name: 'Import' })).toBeVisible();
    });

    it('paints nothing when the app offers no format', () => {
        render(<ImportDialogAction formats={[]} scope="workspace" />, {
            wrapper: AppProviders,
        });

        expect(screen.queryByRole('button')).toBeNull();
    });
});
