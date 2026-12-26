import { shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SyncWorkspaceImportAction } from '../../../src/renderer/app/SyncWorkspaceImportAction.js';

import { AppProviders } from '../support/app-providers.js';

describe('the import of a workspace in Sync (the button of the list of workspaces)', () => {
    afterEach(() => {
        cleanup();
        shellStore.getState().reset();
    });

    it('reads Mandor, Postman, Insomnia and Bruno, with no workspace open', async () => {
        render(<SyncWorkspaceImportAction />, { wrapper: AppProviders });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Import a workspace' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('region', { name: 'Drop files or a folder' })).toHaveTextContent(
            'Mandor · Postman · Insomnia · Bruno',
        );
    });
});
