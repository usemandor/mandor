import type { OutlineNode } from '@mandor/interop-core';
import { success, type ExportedFile, type ExportProgress, type Result } from '@mandor/ipc';
import { bridge, shellStore, StatusLine } from '@mandor/shell';
import { allByPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { ExchangeCards } from '../../src/corner/components/card/ExchangeCards.js';
import { ExportDialogAction } from '../../src/export/components/dialog/ExportDialogAction.js';
import type { ExportChoices } from '../../src/export/components/dialog/ExportFormatMenu.js';
import { exportRunStore } from '../../src/export/export-run-store.js';
import { requestExport } from '../../src/export/lib/export-request.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';
import { AppProviders } from './providers.js';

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
export const TWO: ExportProgress['documents'] = [
    { name: 'Pedidos', state: 'running' },
    { name: null, state: 'waiting' },
];

let hear: (progress: ExportProgress) => void = () => undefined;
/** What answers each write under way, the oldest first. */
let answers: ((result: Result<ExportedFile>) => void)[] = [];

function pending(): Promise<Result<ExportedFile>> {
    return new Promise((resolve) => {
        answers.push(resolve);
    });
}

export async function settle(): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
    });
}

export async function wait(ms: number): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });
}

export function push(documents: ExportProgress['documents']): void {
    act(() => {
        hear({ documents });
    });
}

/** Main answers a write: the oldest under way, unless the test says which. */
export async function answer(result: Result<ExportedFile>, nth = 0): Promise<void> {
    await act(async () => {
        answers.splice(nth, 1)[0]?.(result);
        await vi.advanceTimersByTimeAsync(0);
    });
}

export async function press(name: string): Promise<void> {
    fireEvent.click(screen.getByRole('button', { name }), { detail: 1 });
    await settle();
}

async function openDialog(): Promise<void> {
    act(() => {
        requestExport({ scope: 'workspace' });
    });
    await wait(50);
}

/** The dialog, open, with its one button pressed and the write on its way. */
export async function startExporting(): Promise<void> {
    await openDialog();
    await press('Export');
}

export function card(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[data-part="corner-card"]');
}

export function said(): string {
    const news = document.querySelector('[data-part="card-news"][data-card="export"]');

    return news?.textContent ?? '';
}

export function states(): (string | undefined)[] {
    return allByPart('card-row').map((row) => row.dataset['state']);
}

function listen(): void {
    vi.spyOn(bridge.export, 'outline').mockResolvedValue(
        success({ name: 'Pasarela', nodes: NODES }),
    );
    vi.spyOn(bridge.export, 'write').mockImplementation(pending);
    vi.spyOn(bridge.export, 'retry').mockImplementation(pending);
    vi.spyOn(bridge.export, 'onProgress').mockImplementation((heard) => {
        hear = heard;

        return () => undefined;
    });
    vi.spyOn(bridge.export, 'stop');
    vi.spyOn(bridge.export, 'release');
}

/** The door to the dialog, the cards of the corner and the status line, on a clock of the test. */
export async function openExportWindow(): Promise<void> {
    vi.useFakeTimers();
    answers = [];
    exportRunStore.setState(exportRunStore.getInitialState(), true);
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    shellStore.getState().setActiveWorkspace('personal');
    listen();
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

export function closeExportWindow(): void {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
}
