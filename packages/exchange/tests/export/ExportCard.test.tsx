import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { allByPart, byPart } from '@mandor/ui/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    answer,
    card,
    closeExportWindow,
    openExportWindow,
    press,
    push,
    said,
    settle,
    startExporting,
    states,
    TWO,
    wait,
} from '../support/export-window.js';

beforeEach(openExportWindow);

afterEach(closeExportWindow);

/**
 * Mounted whole with the dialog, it runs the card (ExportCard, ExportCardHeader,
 * ExportDocumentList, ExportDocumentRow, ExportFailedList), its button and what is said aloud
 * (ExportWatch), export-run-store, follow-export, run-words, useExportLand, useExportRunActions
 * and next-start.
 */
describe('an export of several documents, in the card of the corner (ExportCard)', () => {
    it('takes over from the dialog on the first push and follows every document', async () => {
        await startExporting();

        expect(screen.getByRole('dialog', { name: 'Export' })).toBeDefined();

        push(TWO);
        await settle();

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(bridge.export.release).toHaveBeenCalledOnce();
        expect(bridge.export.stop).not.toHaveBeenCalled();
        expect(screen.getByRole('region', { name: 'Exporting' })).toBeDefined();
        expect(byPart('card-header').textContent).toContain('0 of 2');
        expect(states()).toEqual(['running', 'waiting']);
        expect(allByPart('card-row')[1]?.textContent).toContain('Globals');
        expect(byPart('card-status').textContent).toBe('Exporting');
        expect(said()).toBe('Exporting 2 documents');

        push([
            { name: 'Pedidos', state: 'done' },
            { name: null, state: 'running' },
        ]);

        expect(byPart('card-header').textContent).toContain('1 of 2');
    });

    it('leaves once everything is in, and only then says so', async () => {
        await startExporting();
        push(TWO);
        await answer(success({ path: '/tmp/out' }));

        expect(screen.getByRole('region', { name: 'Exported' })).toBeDefined();
        expect(states()).toEqual(['done', 'done']);
        expect(screen.queryByText('Document exported')).toBeNull();

        await wait(900);
        await wait(200);

        expect(card()).toBeNull();
        expect(screen.getByText('Document exported')).toBeDefined();
    });

    it('says so at once when it ends with the card away', async () => {
        await startExporting();
        push(TWO);
        await settle();
        await press('Hide');

        expect(card()).toBeNull();
        expect(byPart('card-status').textContent).toBe('Exporting 0 of 2');

        await answer(success({ path: '/tmp/out' }));

        expect(screen.getByText('Document exported')).toBeDefined();
        expect(document.querySelector('[data-part="card-status"]')).toBeNull();
    });

    it('stops when asked, says so in the card and gives no notice', async () => {
        await startExporting();
        push(TWO);
        await settle();
        push([
            { name: 'Pedidos', state: 'done' },
            { name: null, state: 'running' },
        ]);
        await press('Stop');

        expect(bridge.export.stop).toHaveBeenCalledOnce();

        await answer(success({ path: null }));

        expect(screen.getByRole('region', { name: 'Stopped' })).toBeDefined();
        expect(said()).toBe('Stopped');
        // What it had written went with it: no row may say that it is out.
        expect(states()).toEqual(['waiting', 'waiting']);
        expect(allByPart('card-row')[0]?.textContent).toBe('PedidosNot exported');

        await wait(900);
        await wait(200);

        expect(card()).toBeNull();
        expect(screen.queryByText('Document exported')).toBeNull();
    });
});

describe('a dialog of export while there is a card or a write of its own', () => {
    it('closing it cuts its own write and lets go of what was read', async () => {
        await startExporting();
        push([{ name: 'Pedidos', state: 'running' }]);

        expect(card()).toBeNull();

        await press('Close');

        expect(bridge.export.stop).toHaveBeenCalledOnce();
        expect(bridge.export.release).toHaveBeenCalledOnce();
    });

    it('with one document waits for it and says so itself', async () => {
        await startExporting();
        push([{ name: 'Pedidos', state: 'running' }]);
        await answer(success({ path: '/tmp/pedidos.json' }));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText('Document exported')).toBeDefined();
        expect(bridge.export.stop).not.toHaveBeenCalled();
    });

    it("never cuts the card's export, and is told that one is running", async () => {
        await startExporting();
        push(TWO);
        await settle();
        await startExporting();
        await answer(failure('export-running', 'busy'), 1);

        expect(screen.getByRole('dialog', { name: 'Export' })).toBeDefined();
        expect(screen.getByText(/Another export is still running/u)).toBeDefined();

        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
        await settle();

        expect(bridge.export.stop).not.toHaveBeenCalled();
        expect(screen.getByRole('region', { name: 'Exporting' })).toBeDefined();
    });
});
