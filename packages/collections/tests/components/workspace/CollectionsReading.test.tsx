import { StatusLine } from '@mandor/shell';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { collectionStore } from '../../../src/collection-store.js';
import { CollectionsReading } from '../../../src/components/workspace/CollectionsReading.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(() => {
    cleanup();
    collectionStore.getState().reset();
});

describe('the word of a tree that takes long to read', () => {
    it('stands in the status line while the read lasts', async () => {
        render(
            <>
                <CollectionsReading />
                <StatusLine />
            </>,
            { wrapper: AppProviders },
        );

        act(() => {
            collectionStore.getState().setReading(true);
        });
        // A read that ends sooner than this says nothing, so opening a workspace never flickers.
        expect(screen.queryByText('Reading collections')).toBeNull();
        expect(await screen.findByText('Reading collections')).toBeVisible();

        act(() => {
            collectionStore.getState().setReading(false);
        });
        expect(screen.queryByText('Reading collections')).toBeNull();
    });
});
