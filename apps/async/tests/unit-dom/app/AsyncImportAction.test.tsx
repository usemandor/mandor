import { shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AsyncImportAction } from '../../../src/renderer/app/AsyncImportAction.js';

import { AppProviders } from '../support/app-providers.js';

describe('the import action of Async (the icon of the collections)', () => {
    beforeEach(() => {
        shellStore.getState().reset();
        shellStore.getState().setActiveWorkspace('personal');
    });

    afterEach(() => {
        cleanup();
    });

    it('reads AsyncAPI alone, with no curl to paste', async () => {
        render(<AsyncImportAction />, { wrapper: AppProviders });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Import a document' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('region', { name: 'Drop files or a folder' })).toHaveTextContent(
            'AsyncAPI',
        );
        expect(screen.queryByRole('textbox')).toBeNull();
    });
});
