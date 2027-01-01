import { shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SyncImportAction } from '../../../src/renderer/app/SyncImportAction.js';

import { AppProviders } from '../support/app-providers.js';

describe('the import action of Sync (the icon of the collections)', () => {
    beforeEach(() => {
        shellStore.getState().reset();
        shellStore.getState().setActiveWorkspace('personal');
    });

    afterEach(() => {
        cleanup();
    });

    it('lists the five formats it reads, with the curl field above them', async () => {
        render(<SyncImportAction />, { wrapper: AppProviders });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Import a document' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('region', { name: 'Drop files or a folder' })).toHaveTextContent(
            'OpenAPI · Postman · Insomnia · Bruno · HAR',
        );
        expect(
            screen.getByRole('textbox', { name: 'Paste a curl or grpcurl command' }),
        ).toBeVisible();
    });
});
