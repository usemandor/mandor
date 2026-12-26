import { success, type ImportAdded, type Result } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    importButton,
    line,
    openDialog,
    standInMain,
    told,
} from '../support/import-dialog-harness.js';
import { importRow } from '../support/import-rows.js';

beforeEach(standInMain);

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('an import asked for before its documents are read', () => {
    it('waits for the last document to be read and starts them all together', async () => {
        await openDialog([importRow('Pedidos'), importRow('Lento', { state: 'reading' })]);

        fireEvent.click(importButton());

        expect(bridge.import.start).not.toHaveBeenCalled();

        await told([importRow('Lento')]);

        expect(bridge.import.start).toHaveBeenCalledWith({
            documents: [
                { id: 'Pedidos', way: 'update' },
                { id: 'Lento', way: 'update' },
            ],
        });
    });

    it('stays with what turned out broken while it waited, and goes the next time', async () => {
        const onClose = await openDialog([
            importRow('Pedidos'),
            importRow('Roto', { state: 'reading' }),
        ]);

        fireEvent.click(importButton());
        await told([
            importRow('Pedidos'),
            importRow('Roto', { state: 'unreadable', problem: { code: 'unknown' } }),
        ]);

        expect(bridge.import.start).toHaveBeenCalledWith({
            documents: [{ id: 'Pedidos', way: 'update' }],
        });
        expect(bridge.import.forget).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(line('Roto.json')).toBeVisible();

        await told([importRow('Pedidos', { state: 'done' })]);
        await act(async () => {
            fireEvent.click(importButton());
            await Promise.resolve();
        });

        expect(bridge.import.start).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('goes when what is broken was already on the list', async () => {
        const broken = importRow('Roto', { state: 'unreadable', problem: { code: 'unknown' } });
        const onClose = await openDialog([broken, importRow('Lento', { state: 'reading' })]);

        fireEvent.click(importButton());
        await told([importRow('Lento')]);

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('waits for a folder still being looked at, and says if it was not taken', async () => {
        const { promise, resolve } = Promise.withResolvers<Result<ImportAdded>>();

        vi.mocked(bridge.import.add).mockReturnValue(promise);
        const onClose = await openDialog([importRow('Pedidos')]);

        fireEvent.click(screen.getByRole('button', { name: 'Add a folder' }));
        fireEvent.click(importButton());

        expect(bridge.import.start).not.toHaveBeenCalled();

        await act(async () => {
            resolve(success({ added: null, over: 1024 ** 3 }));
            await promise;
        });

        expect(bridge.import.start).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status')).toHaveTextContent('1 GB');
        expect(onClose).not.toHaveBeenCalled();
    });
});
