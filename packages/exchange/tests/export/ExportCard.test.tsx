import type { OutlineNode } from '@mandor/interop-core';
import { failure, success, type ExportedFile, type ExportProgress, type Result } from '@mandor/ipc';
import { bridge, shellStore, StatusLine } from '@mandor/shell';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { ExchangeCards } from '../../src/corner/components/card/ExchangeCards.js';
import { ExportDialogAction } from '../../src/export/components/dialog/ExportDialogAction.js';
import type { ExportChoices } from '../../src/export/components/dialog/ExportFormatMenu.js';
import { exportRunStore } from '../../src/export/export-run-store.js';
import { requestExport } from '../../src/export/lib/export-request.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';
import { AppProviders } from '../support/providers.js';

const FORMATS: ExportChoices = [{ id: 'mandor', label: 'Mandor' }];

const NODES: OutlineNode[] = [
    {
        children: [{ children: [], id: 'item/0', kind: 'message', label: 'registrarPedido' }],
        id: 'collection/0',
        kind: 'collection',
        label: 'Pedidos',
    },
];

/** Two documents: the second is the global variables, which the format gives no name. */
const TWO: ExportProgress['documents'] = [
    { name: 'Pedidos', state: 'running' },
    { name: null, state: 'waiting' },
];

let hear: (progress: ExportProgress) => void = () => undefined;
/** Answers the writes under way, the oldest first. */
let answers: ((result: Result<ExportedFile>) => void)[] = [];
let stop: MockInstance;
let release: MockInstance;

function pending(): Promise<Result<ExportedFile>> {
    return new Promise((resolve) => {
        answers.push(resolve);
    });
}

async function settle(): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
    });
}

async function wait(ms: number): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });
}

function push(documents: ExportProgress['documents']): void {
    act(() => {
        hear({ documents });
    });
}

async function answer(result: Result<ExportedFile>): Promise<void> {
    await act(async () => {
        answers.shift()?.(result);
        await vi.advanceTimersByTimeAsync(0);
    });
}

async function press(name: string): Promise<void> {
    fireEvent.click(screen.getByRole('button', { name }), { detail: 1 });
    await settle();
}

async function openWindow(): Promise<void> {
    render(
        <>
            <StatusLine />
            <ExportDialogAction formats={FORMATS} scope="workspace" />
            <ExchangeCards onReveal={vi.fn()} onWorkspaceLanded={() => Promise.resolve()} />
        </>,
        { wrapper: AppProviders },
    );
    await settle();
}

async function openDialog(): Promise<void> {
    act(() => {
        requestExport({ scope: 'workspace' });
    });
    await wait(50);
}

/** The dialog, open, with its one button pressed and the write on its way. */
async function startExporting(): Promise<void> {
    await openDialog();
    await press('Export');
}

function card(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[data-part="corner-card"]');
}

function said(): string {
    const news = document.querySelector('[data-part="card-news"][data-card="export"]');

    return news?.textContent ?? '';
}

function states(): (string | undefined)[] {
    return allByPart('card-row').map((row) => row.dataset['state']);
}

beforeEach(async () => {
    vi.useFakeTimers();
    answers = [];
    exportRunStore.setState(exportRunStore.getInitialState(), true);
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    shellStore.getState().setActiveWorkspace('personal');
    vi.spyOn(bridge.export, 'outline').mockResolvedValue(
        success({ name: 'Pasarela', nodes: NODES }),
    );
    vi.spyOn(bridge.export, 'write').mockImplementation(pending);
    vi.spyOn(bridge.export, 'retry').mockImplementation(pending);
    vi.spyOn(bridge.export, 'onProgress').mockImplementation((heard) => {
        hear = heard;

        return () => undefined;
    });
    stop = vi.spyOn(bridge.export, 'stop');
    release = vi.spyOn(bridge.export, 'release');
    await openWindow();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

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
        expect(release).toHaveBeenCalledOnce();
        expect(stop).not.toHaveBeenCalled();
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
        await press('Stop');

        expect(stop).toHaveBeenCalledOnce();

        await answer(success({ path: null }));

        expect(screen.getByRole('region', { name: 'Stopped' })).toBeDefined();
        expect(said()).toBe('Stopped');

        await wait(900);
        await wait(200);

        expect(card()).toBeNull();
        expect(screen.queryByText('Document exported')).toBeNull();
    });

    it('stays with why it failed, and writes it again when asked', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await wait(2000);

        expect(screen.getByRole('region', { name: 'Not exported' })).toBeDefined();
        expect(states()).toEqual(['failed']);
        expect(byPart('card-row').textContent).toContain('Pasarela');
        expect(byPart('card-row').textContent).toContain('could not save');

        await press('Retry Pasarela');
        push(TWO);

        expect(bridge.export.retry).toHaveBeenCalledOnce();
        expect(screen.getByRole('region', { name: 'Exporting' })).toBeDefined();

        await answer(success({ path: '/tmp/out' }));

        expect(states()).toEqual(['done', 'done']);
    });

    it('tells a refusal to write again, and keeps the card', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await press('Retry Pasarela');
        await answer(failure('not-found', 'nothing kept'));

        expect(screen.getByRole('region', { name: 'Not exported' })).toBeDefined();
        expect(allByPart('toast')).toHaveLength(1);
    });

    it('is dropped with its X, and main told to let go of it', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await press('Discard');

        expect(card()).toBeNull();
        expect(stop).toHaveBeenCalledOnce();
    });

    it('goes when another export starts', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await startExporting();

        expect(card()).toBeNull();
    });
});

describe('a dialog of export while there is a card or a write of its own', () => {
    it('closing it cuts its own write and lets go of what was read', async () => {
        await startExporting();
        push([{ name: 'Pedidos', state: 'running' }]);

        expect(card()).toBeNull();

        await press('Close');

        expect(stop).toHaveBeenCalledOnce();
        expect(release).toHaveBeenCalledOnce();
    });

    it('with one document waits for it and says so itself', async () => {
        await startExporting();
        push([{ name: 'Pedidos', state: 'running' }]);
        await answer(success({ path: '/tmp/pedidos.json' }));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText('Document exported')).toBeDefined();
        expect(stop).not.toHaveBeenCalled();
    });

    it("never cuts the card's export, and is told that one is running", async () => {
        await startExporting();
        push(TWO);
        await settle();
        await startExporting();
        await act(async () => {
            answers.splice(1, 1)[0]?.(failure('export-running', 'busy'));
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(screen.getByRole('dialog', { name: 'Export' })).toBeDefined();
        expect(screen.getByText(/Another export is still running/u)).toBeDefined();

        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
        await settle();

        expect(stop).not.toHaveBeenCalled();
        expect(screen.getByRole('region', { name: 'Exporting' })).toBeDefined();
    });
});
