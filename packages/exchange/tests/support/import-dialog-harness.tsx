import { success, type ImportRow, type ImportRowsChanged } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { ImportDialog } from '../../src/import/components/dialog/ImportDialog.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';

import { AppProviders } from './providers.js';

let push: (change: ImportRowsChanged) => void = () => undefined;

/** Main taking every request, and a workspace open for what is imported to land in. */
export function standInMain(): void {
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    shellStore.getState().setActiveWorkspace('personal');
    vi.spyOn(bridge.import, 'onRowsChanged').mockImplementation((handler) => {
        push = handler;

        return () => undefined;
    });
    vi.spyOn(bridge.import, 'add').mockResolvedValue(success({ added: 1 }));
    vi.spyOn(bridge.import, 'start').mockResolvedValue(success({}));
    vi.spyOn(bridge.import, 'forget').mockResolvedValue(success({}));
}

/** The dialog over the documents main holds. */
export async function openDialog(rows: ImportRow[] = [], onClose = vi.fn()): Promise<() => void> {
    vi.spyOn(bridge.import, 'rows').mockResolvedValue(success({ rows }));

    await act(async () => {
        render(
            <ImportDialog formats={['OpenAPI', 'Postman']} onClose={onClose} scope="collection" />,
            { wrapper: AppProviders },
        );
        await Promise.resolve();
    });

    return onClose;
}

/** Main tells these rows, and what follows from them is done. */
export async function told(rows: ImportRow[]): Promise<void> {
    await act(async () => {
        push({ rows, gone: [] });
        await Promise.resolve();
    });
}

export function line(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

export function importButton(): HTMLElement {
    return screen.getByRole('button', { name: 'Import' });
}
