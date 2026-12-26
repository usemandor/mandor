import type { ImportRow } from '@mandor/ipc';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importRowsStore } from '../../src/import/import-rows-store.js';
import { QueueList } from '../../src/queue/components/card/QueueList.js';
import { useQueue } from '../../src/queue/hooks/useQueue.js';
import { queueStore } from '../../src/queue/queue-store.js';
import { importRow } from '../support/import-rows.js';
import { AppProviders } from '../support/providers.js';

const MANY = 1000;
const LANDED = { workspaceId: 'shop', collection: 'orders' };

/** How tall the list shows in the card, which jsdom lays out nowhere. */
const SHOWN = 256;

/** The list as tall as it says all its documents stand. */
function wholeHeight(this: Element): number {
    return Number.parseFloat(this.getAttribute('data-total-size') ?? '0');
}

/** The scroll lands where it is asked to, inside the list, and says so as a browser does. */
function scrollBoxTo(this: Element, options?: ScrollToOptions | number): void {
    const top = typeof options === 'number' ? options : (options?.top ?? 0);

    this.scrollTop = Math.max(0, Math.min(top, this.scrollHeight - SHOWN));
    queueMicrotask(() => {
        fireEvent.scroll(this);
    });
}

function idOf(index: number): string {
    return `d${String(index)}`;
}

/** Document `index`, waiting unless told otherwise. */
function document(index: number, over: Partial<ImportRow> = {}): ImportRow {
    return importRow(idOf(index), { name: `Document ${String(index)}`, state: 'waiting', ...over });
}

function Listed() {
    return <QueueList view={useQueue()} />;
}

/** The list of the card with a thousand documents, the ones given as they are given. */
async function openMany(given: readonly ImportRow[]): Promise<void> {
    const known = new Map(given.map((row) => [row.id, row]));
    const rows = Array.from({ length: MANY }, (_, i) => known.get(idOf(i)) ?? document(i));

    importRowsStore.getState().apply({ rows, gone: [] });

    await act(async () => {
        render(<Listed />, { wrapper: AppProviders });
        await Promise.resolve();
    });
}

async function told(rows: ImportRow[]): Promise<void> {
    await act(async () => {
        importRowsStore.getState().apply({ rows, gone: [] });
        await Promise.resolve();
    });
}

function button(index: number): HTMLElement {
    return screen.getByRole('button', {
        name: new RegExp(`Document ${String(index)}(?!\\d)`, 'u'),
    });
}

async function pressKey(from: HTMLElement, key: string): Promise<void> {
    await act(async () => {
        fireEvent.keyDown(from, { key });
        await Promise.resolve();
    });
}

beforeEach(() => {
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    queueStore.setState(queueStore.getInitialState(), true);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(wholeHeight);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(SHOWN);
    Object.defineProperty(Element.prototype, 'scrollTo', {
        configurable: true,
        value: scrollBoxTo,
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(Element.prototype, 'scrollTo');
});

/** It runs QueueList over CardList, useCardFollow, reach-from and queue-stop with more than a screenful. */
describe('a queue longer than its card (QueueList)', () => {
    it('draws only the documents on screen, and says how many there are', async () => {
        await openMany([]);

        const rows = allByPart('card-row');

        expect(rows.length).toBeGreaterThan(8);
        expect(rows.length).toBeLessThan(60);
        expect(rows[0]?.getAttribute('aria-setsize')).toBe(String(MANY));
        expect(rows[1]?.getAttribute('aria-posinset')).toBe('2');
    });

    it('goes after the document being written until the person moves the list', async () => {
        await openMany([document(500, { state: 'running' })]);

        expect(screen.getByText('Document 500')).toBeDefined();

        await told([document(500, { state: 'done' }), document(600, { state: 'running' })]);

        expect(screen.getByText('Document 600')).toBeDefined();

        fireEvent.wheel(byPart('card-list'));
        await told([document(600, { state: 'done' }), document(700, { state: 'running' })]);

        expect(screen.queryByText('Document 700')).toBeNull();
    });

    it('takes the arrows to the next thing to press, however far down it is', async () => {
        await openMany([
            document(0, { state: 'done', landed: LANDED }),
            document(400, { state: 'failed', problem: { code: 'locked' } }),
            document(900, { state: 'done', landed: LANDED }),
        ]);

        act(() => {
            button(0).focus();
        });
        await pressKey(button(0), 'ArrowDown');

        expect(globalThis.document.activeElement).toBe(button(400));

        await pressKey(button(400), 'End');

        expect(globalThis.document.activeElement).toBe(button(900));

        await pressKey(button(900), 'Home');

        expect(globalThis.document.activeElement).toBe(button(0));
    });

    it('is one stop of the tabulator, at the row the keyboard was left on', async () => {
        await openMany([
            document(0, { state: 'done', landed: LANDED }),
            document(400, { state: 'failed', problem: { code: 'locked' } }),
        ]);

        expect([button(0).tabIndex, button(400).tabIndex]).toEqual([0, -1]);

        act(() => {
            button(400).focus();
        });

        expect([button(0).tabIndex, button(400).tabIndex]).toEqual([-1, 0]);

        // Sent again, it has nothing to press: the stop goes back to the first that has.
        await told([document(400)]);

        expect(button(0).tabIndex).toBe(0);
    });
});
