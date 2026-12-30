import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importButton, line, openDialog, standInMain } from '../support/import-dialog-harness.js';
import { importRow } from '../support/import-rows.js';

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

beforeEach(standInMain);

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the import dialog with no documents (ImportEmpty)', () => {
    it('says what it takes and asks for files or a folder through the door of its scope', async () => {
        await openDialog();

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
        await openDialog();
        const file = new File(['{}'], 'api.json');

        await act(async () => {
            fireEvent.drop(screen.getByRole('dialog'), {
                dataTransfer: { types: ['Files'], files: [file] },
            });
            await Promise.resolve();
        });

        expect(bridge.import.add).toHaveBeenCalledWith(expect.objectContaining({ from: [file] }));
    });

    it('says in the place of the formats why what was let go was not taken', async () => {
        vi.mocked(bridge.import.add).mockResolvedValue(success({ added: null, over: 1024 ** 3 }));
        await openDialog();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Choose files' }));
            await Promise.resolve();
        });

        expect(screen.getByRole('status')).toHaveTextContent('1 GB');
        expect(document.querySelector('[data-part="import-formats"]')).toBeNull();
        expect(document.querySelector('[data-part="toast"]')).toBeNull();
    });
});

describe('the import dialog with documents (DocumentList, DocumentRow, LineMark, ImportApply)', () => {
    it('groups them by format (FormatRow), what cannot be read first (UnreadableRow, TornRow)', async () => {
        await openDialog([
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
        expect(byPart('line-reason', line('roto.json'))).toHaveTextContent(
            'Not a format Mandor reads',
        );
        expect(line('roto.json').querySelector('[data-part="checkbox"]')).toBeNull();
    });

    it('starts the marked ones with the way chosen for each (WaySelect), closes and forgets the rest', async () => {
        const onClose = await openDialog([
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

    it('only closes when nothing is marked (FormatRow takes its group out)', async () => {
        const onClose = await openDialog([importRow('Pedidos'), importRow('Pagos')]);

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
        await openDialog([importRow('Pedidos')]);

        fireEvent.click(line('Pedidos'));

        expect(line('Pedidos').getAttribute('aria-checked')).toBe('false');
        expect(line('Postman').getAttribute('aria-checked')).toBe('false');
    });

    it('narrows by name, and Escape clears the filter before it closes (DocumentBar)', async () => {
        const onClose = await openDialog([importRow('Catálogo'), importRow('Pagos')]);

        typeFilter('catalogo');

        expect(names()).toEqual(['Postman', 'Catálogo']);

        typeFilter('zzz');

        expect(screen.getByText('Nothing by that name')).toBeVisible();

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        expect(names()).toEqual(['Postman', 'Catálogo', 'Pagos']);
        expect(onClose).not.toHaveBeenCalled();
    });

    it('forgets what was not started when it is closed', async () => {
        const onClose = await openDialog([importRow('Pedidos')]);

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(bridge.import.forget).toHaveBeenCalledWith({ ids: 'unstarted' });
        expect(bridge.import.start).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('says what of a document will not come as it was (DocumentNotes)', async () => {
        await openDialog([
            importRow('Pedidos', {
                notes: [{ code: 'scriptsNotApproved', values: { count: '2' } }],
            }),
        ]);

        const pedidos = line('Pedidos');

        expect(pedidos.getAttribute('aria-description')).toBe('1 note');

        fireEvent.click(screen.getByRole('button', { name: '1 note' }));

        await waitFor(() => {
            expect(
                screen.getByText('2 scripts from another app are imported and not yet approved'),
            ).toBeVisible();
        });
        expect(pedidos.getAttribute('aria-checked')).toBe('true');
    });

    it('names what is lost under the note, and how many more there are', async () => {
        const values = { count: '12', named: 'create: text/xml; list: text/csv', more: '10' };

        await openDialog([importRow('Pedidos', { notes: [{ code: 'bodyTypesDropped', values }] })]);
        fireEvent.click(screen.getByRole('button', { name: '1 note' }));

        await waitFor(() => {
            expect(screen.getByText('create: text/xml; list: text/csv')).toBeVisible();
        });
        expect(screen.getByText('and 10 more')).toBeVisible();
    });
});
