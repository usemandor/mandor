import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ImportDoor } from '../../src/import/components/dialog/ImportDoor.js';

import { AppProviders } from '../support/providers.js';

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();
    shellStore.getState().reset();
});

describe('the door of an import', () => {
    it('is an icon that opens the import once a workspace is open', () => {
        const onOpen = vi.fn();

        shellStore.getState().setActiveWorkspace('personal');
        render(<ImportDoor onOpen={onOpen} scope="collection" />, { wrapper: AppProviders });
        fireEvent.click(screen.getByRole('button', { name: 'Import a document' }));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it('waits while no workspace is open, because the collection would have nowhere to go', () => {
        render(<ImportDoor onOpen={vi.fn()} scope="collection" />, { wrapper: AppProviders });

        expect(screen.getByRole('button', { name: 'Import a document' })).toBeDisabled();
    });

    it('asks for a workspace of its own without one open, because it makes it', () => {
        const onOpen = vi.fn();

        render(<ImportDoor onOpen={onOpen} scope="workspace" />, { wrapper: AppProviders });
        const door = screen.getByRole('button', { name: 'Import a workspace' });

        fireEvent.click(door);

        expect(door).toHaveTextContent('Import');
        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it('says its whole name as a line of an empty region', () => {
        const onOpen = vi.fn();

        shellStore.getState().setActiveWorkspace('personal');
        render(<ImportDoor onOpen={onOpen} place="empty" scope="collection" />, {
            wrapper: AppProviders,
        });
        const line = screen.getByRole('button', { name: 'Import a document' });

        fireEvent.click(line);

        expect(line).toHaveTextContent('Import a document');
        expect(onOpen).toHaveBeenCalledTimes(1);
    });
});
