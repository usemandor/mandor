import { success, type ImportRow, type ImportRowsChanged } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ImportDialog } from '../../src/import/components/dialog/ImportDialog.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';

import { importRow } from '../support/import-rows.js';
import { AppProviders } from '../support/providers.js';

const FORMATS = ['OpenAPI', 'Postman'];

let push: (change: ImportRowsChanged) => void = () => undefined;

async function open(rows: ImportRow[] = [], onClose = vi.fn()): Promise<() => void> {
    vi.spyOn(bridge.import, 'rows').mockResolvedValue(success({ rows }));

    await act(async () => {
        render(<ImportDialog formats={FORMATS} onClose={onClose} scope="collection" />, {
            wrapper: AppProviders,
        });
        await Promise.resolve();
    });

    return onClose;
}

function told(rows: ImportRow[]): void {
    act(() => {
        push({ rows, gone: [] });
    });
}

function line(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

function names(): (string | null)[] {
    return screen
        .getAllByRole('treeitem')
        .map((item) => document.getElementById(item.getAttribute('aria-labelledby') ?? ''))
        .map((label) => label?.textContent ?? null);
}

function typeFilter(value: string): void {
    const field = screen.getByRole('searchbox', { name: 'Filter' });

    field.textContent = value;
    fireEvent.input(field);
}

function importButton(): HTMLElement {
    return screen.getByRole('button', { name: 'Import' });
}

beforeEach(() => {
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    shellStore.getState().setActiveWorkspace('personal');
    vi.spyOn(bridge.import, 'onRowsChanged').mockImplementation((handler) => {
        push = handler;

        return () => undefined;
    });
    vi.spyOn(bridge.import, 'add').mockResolvedValue(success({ added: 1 }));
    vi.spyOn(bridge.import, 'start').mockResolvedValue(success({}));
    vi.spyOn(bridge.import, 'forget').mockResolvedValue(success({}));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the import dialog with no documents (ImportEmpty)', () => {
    it('says what it takes and asks for files or a folder through the door of its scope', async () => {
        await open();

        expect(screen.getByRole('region', { name: 'Drop files or a folder' })).toHaveTextContent(
            'OpenAPI · Postman',
        );
        expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Choose folder' }));
            await Promise.resolve();
        });

        expect(bridge.import.add).toHaveBeenCalledWith({
            door: { scope: 'collection', workspaceId: 'personal' },
            from: 'folder',
        });
    });

    it('takes what is dropped anywhere on the sheet', async () => {
        await open();
        const file = new File(['{}'], 'api.json');

        await act(async () => {
            fireEvent.drop(screen.getByRole('dialog'), {
                dataTransfer: { types: ['Files'], files: [file] },
            });
            await Promise.resolve();
        });

        expect(bridge.import.add).toHaveBeenCalledWith(expect.objectContaining({ from: [file] }));
    });
});

describe('the import dialog with documents (DocumentList, DocumentRow, LineMark, ImportApply)', () => {
    it('groups them by format (FormatRow), what cannot be read first (UnreadableRow, TornRow)', async () => {
        await open([
            importRow('Pedidos'),
            importRow('Catalogo', { format: 'OpenAPI' }),
            importRow('Roto', {
                file: 'roto.json',
                state: 'unreadable',
                problem: { code: 'unknown' },
            }),
            importRow('Cola', { state: 'waiting' }),
        ]);

        expect(names()).toEqual([
            'Cannot be read',
            'roto.json',
            'OpenAPI',
            'Catalogo',
            'Postman',
            'Pedidos',
        ]);
        expect(line('roto.json').getAttribute('aria-disabled')).toBe('true');
        expect(byPart('line-reason', line('roto.json'))).not.toBeNull();
    });

    it('starts the marked ones with the way chosen for each (WaySelect), closes and forgets the rest', async () => {
        const onClose = await open([
            importRow('Pedidos', { here: true }),
            importRow('Pagos'),
            importRow('Envios'),
        ]);

        fireEvent.click(byPart('checkbox', line('Pagos')));
        fireEvent.pointerDown(
            screen.getByRole('button', { name: 'Pedidos is already in the workspace: Update' }),
            { button: 0, ctrlKey: false },
        );
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Import as a copy' }));
        await waitFor(() => {
            expect(screen.queryByRole('menu')).toBeNull();
        });
        await act(async () => {
            fireEvent.click(importButton());
            await Promise.resolve();
        });

        expect(bridge.import.start).toHaveBeenCalledWith({
            documents: [
                { id: 'Pedidos', way: 'copy' },
                { id: 'Envios', way: 'update' },
            ],
        });
        expect(bridge.import.forget).toHaveBeenCalledWith({ ids: 'unstarted' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('waits for the last document to be read and starts them all together', async () => {
        await open([importRow('Pedidos'), importRow('Lento', { state: 'reading' })]);

        fireEvent.click(importButton());

        expect(bridge.import.start).not.toHaveBeenCalled();

        await act(async () => {
            told([importRow('Lento')]);
            await Promise.resolve();
        });

        expect(bridge.import.start).toHaveBeenCalledWith({
            documents: [
                { id: 'Pedidos', way: 'update' },
                { id: 'Lento', way: 'update' },
            ],
        });
    });

    it('only closes when nothing is marked (FormatRow takes its group out)', async () => {
        const onClose = await open([importRow('Pedidos'), importRow('Pagos')]);

        fireEvent.click(byPart('checkbox', line('Postman')));

        expect(line('Pagos').getAttribute('aria-checked')).toBe('false');

        await act(async () => {
            fireEvent.click(importButton());
            await Promise.resolve();
        });

        expect(bridge.import.start).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('marks and unmarks with a press on the line', async () => {
        await open([importRow('Pedidos')]);

        fireEvent.click(line('Pedidos'));

        expect(line('Pedidos').getAttribute('aria-checked')).toBe('false');
        expect(line('Postman').getAttribute('aria-checked')).toBe('false');
    });

    it('narrows by name, and Escape clears the filter before it closes (DocumentBar)', async () => {
        const onClose = await open([importRow('Catálogo'), importRow('Pagos')]);

        typeFilter('catalogo');

        expect(names()).toEqual(['Postman', 'Catálogo']);

        typeFilter('zzz');

        expect(screen.getByText('Nothing by that name')).toBeVisible();

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        expect(names()).toEqual(['Postman', 'Catálogo', 'Pagos']);
        expect(onClose).not.toHaveBeenCalled();
    });

    it('forgets what was not started when it is closed', async () => {
        const onClose = await open([importRow('Pedidos')]);

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(bridge.import.forget).toHaveBeenCalledWith({ ids: 'unstarted' });
        expect(bridge.import.start).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('says what of a document will not come as it was (DocumentNotes)', async () => {
        await open([
            importRow('Pedidos', {
                notes: [{ code: 'scriptsNotApproved', values: { count: '2' } }],
            }),
        ]);

        const pedidos = line('Pedidos');

        expect(pedidos.getAttribute('aria-description')).toBe('1 note');

        fireEvent.click(screen.getByRole('button', { name: '1 note' }));

        await waitFor(() => {
            expect(
                screen.getByText('2 scripts from another app come in, not approved.'),
            ).toBeVisible();
        });
        expect(pedidos.getAttribute('aria-checked')).toBe('true');
    });
});
