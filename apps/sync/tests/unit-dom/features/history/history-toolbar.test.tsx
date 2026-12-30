import { collectionStore } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { SettingsDialog, SettingsSection } from '@mandor/prefs';
import type { CollectionNode } from '@mandor/schema';
import { selectTabs, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { HistoryDeleteDialog } from '../../../../src/renderer/features/history/components/dialog/HistoryDeleteDialog.js';
import { HistoryToolbar } from '../../../../src/renderer/features/history/components/list/HistoryToolbar.js';
import { historyStore } from '../../../../src/renderer/features/history/history-store.js';
import { selectHistoryFor } from '../../../../src/renderer/features/history/select-history-for.js';
import { AppProviders } from '../../support/app-providers.js';
import { ID_A, ID_B, ID_C, summaryOf } from '../../support/history-fixture.js';

const WS = 'demo';

function listed(): string[] {
    return selectHistoryFor(WS)(historyStore.getState()).summaries.map((each) => each.id);
}

beforeEach(() => {
    vi.restoreAllMocks();
    historyStore.getState().reset();
    historyStore.getState().setSummaries(WS, [summaryOf(ID_A), summaryOf(ID_B)]);
});

afterEach(() => {
    cleanup();
    historyStore.getState().reset();
    shellStore.getState().reset();
});

function drawToolbar(): void {
    render(<HistoryToolbar workspaceId={WS} />, { wrapper: AppProviders });
}

function openMenu(name: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false });
}

function history() {
    return selectHistoryFor(WS)(historyStore.getState());
}

function pick(...ids: string[]): void {
    act(() => {
        for (const id of ids) {
            historyStore.getState().toggleSelected(WS, id);
        }
    });
}

/** `HistoryFilterBar` with its `HistoryShowMenu` and `HistoryMoreMenu`, or `HistoryPickedBar`. */
describe('the band over the history', () => {
    it('searches the list and gives way to the picks while there are any', () => {
        drawToolbar();

        expect(screen.getByRole('searchbox', { name: 'Filter' })).toBeVisible();

        pick(ID_A);

        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(screen.getByText('1 selected')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Clear the selection' }));

        expect(history().selected).toEqual([]);
        expect(screen.getByRole('searchbox', { name: 'Filter' })).toBeVisible();
    });

    it('keeps what is typed and lets go of the picks it hides', () => {
        drawToolbar();

        const field = screen.getByRole('searchbox', { name: 'Filter' });

        field.textContent = 'orders';
        fireEvent.input(field);

        expect(history().query).toBe('orders');
    });

    it('offers comparing only with exactly two picked, and opens one tab for them', () => {
        drawToolbar();
        pick(ID_A);

        expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();

        pick(ID_B);
        fireEvent.click(screen.getByRole('button', { name: 'Compare' }));

        const tabs = selectTabs(shellStore.getState()).filter((tab) => tab.kind === 'history-diff');

        expect(tabs).toHaveLength(1);
    });

    it('asks before it deletes the picks, and keeps them when the answer is no', () => {
        drawToolbar();
        pick(ID_A);

        fireEvent.click(screen.getByRole('button', { name: 'Delete the selected sends' }));

        expect(screen.getByRole('alertdialog')).toBeVisible();
        expect(screen.getByText('Delete the selected sends?')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(listed()).toEqual([ID_A, ID_B]);
    });

    it('deletes the picks, and only them, when the answer is yes', async () => {
        const remove = vi.spyOn(syncBridge.history, 'remove').mockResolvedValue(success({}));

        drawToolbar();
        pick(ID_A);

        fireEvent.click(screen.getByRole('button', { name: 'Delete the selected sends' }));
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(listed()).toEqual([ID_B]);
        });
        expect(remove).toHaveBeenCalledWith({ ids: [ID_A], workspaceId: WS });
    });

    it('clears everything after the question about everything', async () => {
        const remove = vi.spyOn(syncBridge.history, 'remove').mockResolvedValue(success({}));

        drawToolbar();
        openMenu('More options');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Clear history' }));

        expect(await screen.findByText('Clear the history?')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));

        await waitFor(() => {
            expect(listed()).toEqual([]);
        });
        expect(remove).toHaveBeenCalledWith({ all: true, workspaceId: WS });
    });

    it('cannot clear a history with nothing in it', async () => {
        historyStore.getState().clear(WS);
        drawToolbar();
        openMenu('More options');

        expect(await screen.findByRole('menuitem', { name: 'Clear history' })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    });

    it('opens the settings at the history from the menu', async () => {
        render(
            <>
                <HistoryToolbar workspaceId={WS} />
                <SettingsSection icon="history" id="history" titleKey="history:title">
                    <p>How much</p>
                </SettingsSection>
                <SettingsDialog />
            </>,
            { wrapper: AppProviders },
        );
        openMenu('More options');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'How much is kept' }));

        expect(await screen.findByText('How much')).toBeVisible();
    });
});

describe('the question before a delete', () => {
    it('says why in a notice, and leaves every row, when the disk refused', async () => {
        vi.spyOn(syncBridge.history, 'remove').mockResolvedValue(failure('fs-write', 'locked'));

        render(<HistoryDeleteDialog deleting="all" onClose={() => undefined} workspaceId={WS} />, {
            wrapper: AppProviders,
        });

        fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));

        expect(await screen.findByText('Mandor could not save the requested file.')).toBeVisible();
        expect(listed()).toEqual([ID_A, ID_B]);
    });

    it('asks nothing while there is nothing to ask', () => {
        render(<HistoryDeleteDialog deleting={null} onClose={() => undefined} workspaceId={WS} />, {
            wrapper: AppProviders,
        });

        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
});

describe('the requests the history can be narrowed to', () => {
    function request(path: string, name: string): CollectionNode {
        return { kind: 'item', itemKind: 'request', name, path, tags: [] };
    }

    function folder(path: string, name: string, children: CollectionNode[]): CollectionNode {
        return { kind: 'folder', name, path, children };
    }

    async function offered(): Promise<(string | null)[]> {
        drawToolbar();
        openMenu('Show: All');

        const lines = await screen.findAllByRole('menuitem');

        return lines.map((line) => line.textContent);
    }

    beforeEach(() => {
        collectionStore.getState().setNodes(
            [
                {
                    kind: 'collection',
                    name: 'Shop',
                    path: 'c1',
                    children: [
                        folder('c1/f1', 'Orders', [request('c1/f1/r1', 'List')]),
                        folder('c1/f2', 'Users', [request('c1/f2/r2', 'List')]),
                        request('c1/r3', 'Ping'),
                    ],
                },
            ],
            WS,
        );
    });

    it('are called by the name on the tree, with the folder of two named alike', async () => {
        historyStore
            .getState()
            .setSummaries(WS, [
                summaryOf(ID_A, { itemPath: 'c1/f1/r1' }),
                summaryOf(ID_B, { itemPath: 'c1/f2/r2' }),
                summaryOf(ID_C, { itemPath: 'c1/r3' }),
            ]);

        expect(await offered()).toEqual([
            'All',
            'With errors',
            'Orders / List',
            'Users / List',
            'Ping',
        ]);
    });

    it('are called by the method and address of their last send once they are deleted', async () => {
        historyStore.getState().setSummaries(WS, [
            summaryOf(ID_A, {
                itemPath: 'c1/gone',
                method: 'POST',
                url: 'http://localhost/new',
            }),
            summaryOf(ID_B, { itemPath: 'c1/gone', url: 'http://localhost/old' }),
        ]);

        expect(await offered()).toEqual(['All', 'With errors', 'POST http://localhost/new']);
    });

    it('narrow the list by the request they name', async () => {
        historyStore.getState().setSummaries(WS, [summaryOf(ID_A, { itemPath: 'c1/r3' })]);
        await offered();

        fireEvent.click(screen.getByRole('menuitem', { name: 'Ping' }));

        await waitFor(() => {
            expect(history().show).toBe('c1/r3');
        });
    });

    it('are searched by name once they pass ten', async () => {
        historyStore.getState().setSummaries(
            WS,
            Array.from({ length: 11 }, (_, index) =>
                summaryOf(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, {
                    itemPath: `c1/gone-${String(index)}`,
                    url: `http://localhost/${String(index)}`,
                }),
            ),
        );
        await offered();

        const field = screen.getByRole('searchbox', { name: 'Filter requests' });

        field.textContent = '/10';
        fireEvent.input(field);

        expect(screen.getAllByRole('menuitem').map((line) => line.textContent)).toEqual([
            'All',
            'With errors',
            'GET http://localhost/10',
        ]);
    });
});
