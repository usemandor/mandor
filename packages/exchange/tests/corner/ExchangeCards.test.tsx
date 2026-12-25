import { success, type ImportRow, type ImportRowsChanged } from '@mandor/ipc';
import { bridge, consoleStore, StatusLine } from '@mandor/shell';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importRowsStore } from '../../src/import/import-rows-store.js';
import { ExchangeCards } from '../../src/corner/components/card/ExchangeCards.js';
import { queueStore } from '../../src/queue/queue-store.js';
import { importRow } from '../support/import-rows.js';
import { AppProviders } from '../support/providers.js';

const IN_SHOP = { workspaceId: 'shop', collection: 'orders' };

let push: (change: ImportRowsChanged) => void = () => undefined;

const reveal = vi.fn();
const openWorkspace = vi.fn(() => Promise.resolve());

/** The card with the status line its button stands on, and main holding these rows. */
async function open(rows: ImportRow[]): Promise<void> {
    vi.spyOn(bridge.import, 'rows').mockResolvedValue(success({ rows }));

    await act(async () => {
        render(
            <>
                <StatusLine />
                <ExchangeCards onReveal={reveal} onWorkspaceLanded={openWorkspace} />
            </>,
            { wrapper: AppProviders },
        );
        await Promise.resolve();
    });
}

function told(rows: ImportRow[], gone: string[] = []): void {
    act(() => {
        push({ rows, gone });
    });
}

function card(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[data-part="corner-card"]');
}

function press(name: string): void {
    fireEvent.click(screen.getByRole('button', { name }), { detail: 1 });
}

function news(): string {
    return byPart('card-news').textContent;
}

function status(): HTMLElement {
    return byPart('card-status');
}

beforeEach(() => {
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    queueStore.setState(queueStore.getInitialState(), true);
    vi.spyOn(bridge.import, 'onRowsChanged').mockImplementation((heard) => {
        push = heard;

        return () => undefined;
    });
    reveal.mockClear();
    openWorkspace.mockClear();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

/**
 * Mounted whole, it runs the card (QueuePanel, QueueHeader, QueueList, QueueRow and its
 * QueuePendingLine, QueueDoneLine and QueueFailedLine), what is there without it (QueueWatch,
 * QueueStatus), queue-context, its hooks (useQueue, useQueueActions, useQueueLeave,
 * useQueueNews, useOpenLanded), what they lean on (forget-rows, status-words) and the shared
 * pieces of a card (CardHeader, CardHideButton, CardList, CardRow, CardStateLine, CardDoneMark,
 * CardFailedLine, CardNews, CardStatusButton, useCardLeave, card-row-context). A list longer than the card is
 * `queue/QueueList.test.tsx`.
 */
describe('the card of the import queue (ExchangeCards)', () => {
    it('finds what main was doing and counts it, without naming each document aloud', async () => {
        await open([
            importRow('a', { name: 'Orders', state: 'done' }),
            importRow('b', { name: 'Payments', state: 'running' }),
            importRow('c', { name: 'Users', state: 'waiting' }),
            importRow('d', { name: 'Not sent' }),
        ]);

        expect(screen.getByRole('region', { name: 'Importing' })).toBeDefined();
        expect(byPart('card-header').textContent).toContain('1 of 3');
        expect(allByPart('card-row').map((row) => row.dataset['state'])).toEqual([
            'done',
            'running',
            'waiting',
        ]);
        expect(screen.getByRole('progressbar', { name: 'Import progress' })).toBeDefined();
        expect(news()).toBe('Importing 3 documents');
    });

    it('shows nothing while nothing was sent', async () => {
        await open([importRow('a')]);

        expect(card()).toBeNull();
        expect(document.querySelector('[data-part="card-status"]')).toBeNull();
    });

    it('hides, and comes back from the status line that says how far it went', async () => {
        await open([importRow('a', { state: 'running' })]);

        expect(status().textContent).toBe('Importing');

        press('Hide');

        expect(card()).toBeNull();
        expect(status().textContent).toBe('Importing 0 of 1');
        expect(status().getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(status());

        expect(card()).not.toBeNull();
    });

    it('keeps the keyboard at hand when it is hidden with a key', async () => {
        await open([importRow('a', { state: 'running' })]);

        fireEvent.click(screen.getByRole('button', { name: 'Hide' }), { detail: 0 });

        expect(document.activeElement).toBe(status());
    });

    it('stops what waits', async () => {
        const stop = vi.spyOn(bridge.import, 'stop');

        await open([importRow('a', { state: 'waiting' })]);
        await act(async () => {
            press('Stop');
            await Promise.resolve();
        });

        expect(stop).toHaveBeenCalledOnce();
    });

    it('keeps only what was left out, with why, another go and a way to drop it', async () => {
        const retry = vi.spyOn(bridge.import, 'retry');
        const forget = vi.spyOn(bridge.import, 'forget');

        await open([
            importRow('a', { name: 'Orders', state: 'done' }),
            importRow('b', { name: 'Gone', state: 'failed', problem: { code: 'missing' } }),
        ]);

        expect(screen.getByRole('region', { name: 'Not imported' })).toBeDefined();
        expect(allByPart('card-row')).toHaveLength(1);
        expect(allByPart('card-row')[0]?.textContent).toContain('Gone');
        expect(status().textContent).toBe('1 not imported');
        expect(news()).toBe('1 not imported');
        // What did get in is counted no more by whatever is imported next.
        expect(forget).toHaveBeenCalledExactlyOnceWith({ ids: ['a'] });

        await act(async () => {
            press('Retry Gone');
            press('Discard');
            await Promise.resolve();
        });

        expect(retry).toHaveBeenCalledWith({ id: 'b' });
        expect(forget).toHaveBeenCalledWith({ ids: ['a', 'b'] });
    });

    it('starts the list of what was left out at its top', async () => {
        await open([importRow('a', { state: 'running' })]);
        const working = byPart('card-list');

        told([importRow('a', { state: 'failed', problem: { code: 'missing' } })]);

        expect(byPart('card-list')).not.toBe(working);
    });

    it('writes to the console what main adds about a failure', async () => {
        consoleStore.getState().clear();
        await open([importRow('a', { name: 'Orders', state: 'running' })]);

        told([
            importRow('a', {
                name: 'Orders',
                state: 'failed',
                problem: { code: 'failed', detail: 'EPERM: not permitted' },
            }),
        ]);

        const entry = consoleStore.getState().entries.at(-1);

        expect(entry?.text).toContain('Orders: ');
        expect(entry?.detail).toBe('EPERM: not permitted');
        expect(
            screen.getByRole('button', { name: 'Retry Orders' }).getAttribute('aria-description'),
        ).toBe('EPERM: not permitted');
    });

    it('takes the person to where a document went in, the arrows walking the rows', async () => {
        vi.spyOn(bridge.workspace, 'list').mockResolvedValue(
            success([{ id: 'shop', kind: 'sync', name: 'Shop', contents: null, modifiedAt: null }]),
        );
        await open([
            importRow('a', { name: 'Orders', state: 'done', landed: IN_SHOP }),
            importRow('b', { name: 'Users', state: 'done', landed: IN_SHOP }),
            importRow('c', { name: 'Payments', state: 'running' }),
        ]);
        const orders = screen.getByRole('button', { name: /Orders/u });
        const users = screen.getByRole('button', { name: /Users/u });

        expect([orders.tabIndex, users.tabIndex]).toEqual([0, -1]);

        act(() => {
            orders.focus();
        });
        fireEvent.keyDown(orders, { key: 'ArrowDown' });

        expect(document.activeElement).toBe(users);
        expect([orders.tabIndex, users.tabIndex]).toEqual([-1, 0]);

        fireEvent.keyDown(users, { key: 'Home' });

        expect(document.activeElement).toBe(orders);

        await act(async () => {
            fireEvent.click(orders);
            await Promise.resolve();
        });

        expect(reveal).toHaveBeenCalledWith('shop', 'orders');
    });

    it('says so when the workspace a document went into is not here any more', async () => {
        vi.spyOn(bridge.workspace, 'list').mockResolvedValue(success([]));
        await open([
            importRow('a', { name: 'Orders', state: 'done', landed: IN_SHOP }),
            importRow('b', { state: 'running' }),
        ]);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Orders/u }));
            await Promise.resolve();
        });

        expect(reveal).not.toHaveBeenCalled();
        expect(screen.getAllByText('That workspace is not here any more').length).toBeGreaterThan(
            0,
        );
    });

    it('opens once the workspace many documents make, with the first that lands', async () => {
        queueStore.getState().started(['a', 'b'], true);
        await open([importRow('a', { state: 'running' }), importRow('b', { state: 'waiting' })]);

        told([importRow('a', { state: 'done', landed: IN_SHOP })]);
        told([importRow('b', { state: 'done', landed: IN_SHOP })]);

        expect(openWorkspace).toHaveBeenCalledExactlyOnceWith('shop');
    });

    it('waits for a pointer that came to it, not for the one it came out under', async () => {
        await open([importRow('a', { state: 'running' })]);
        vi.useFakeTimers();
        told([importRow('a', { state: 'done' })]);

        const shown = byPart('corner-card');

        fireEvent.pointerMove(shown, { movementX: 0, movementY: 0 });
        fireEvent.pointerMove(shown, { movementX: 2, movementY: 0 });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        expect(shown.dataset['state']).toBe('open');

        fireEvent.pointerLeave(shown);
        fireEvent.pointerMove(shown, { movementX: 0, movementY: 0 });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(900);
        });

        expect(shown.dataset['state']).toBe('closed');
    });

    it('leaves by itself once everything is in, and waits while someone is on it', async () => {
        const forget = vi.spyOn(bridge.import, 'forget');

        await open([importRow('a', { state: 'running' })]);
        vi.useFakeTimers();
        told([importRow('a', { state: 'done' })]);

        act(() => {
            card()?.focus();
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(3000);
        });

        expect(card()?.dataset['state']).toBe('open');
        expect(byPart('card-header').textContent).toContain('Imported1 of 1');
        expect(status().textContent).toBe('Imported');
        expect(news()).toBe('Import finished');

        act(() => {
            card()?.blur();
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(900);
        });

        expect(card()?.dataset['state']).toBe('closed');

        await act(async () => {
            await vi.advanceTimersByTimeAsync(200);
        });

        expect(forget).toHaveBeenCalledWith({ ids: ['a'] });

        told([], ['a']);

        expect(card()).toBeNull();
    });
});
