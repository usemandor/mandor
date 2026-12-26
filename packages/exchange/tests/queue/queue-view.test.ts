import { describe, expect, it } from 'vitest';

import { leadsSomewhere, queueView } from '../../src/queue/lib/queue-view.js';
import { queueStore } from '../../src/queue/queue-store.js';
import { importRow } from '../support/import-rows.js';

function view(...rows: ReturnType<typeof importRow>[]) {
    return queueView(
        rows.map((row) => row.id),
        Object.fromEntries(rows.map((row) => [row.id, row])),
    );
}

const LANDED = { workspaceId: 'shop', collection: 'orders' };

describe('what the card says of the rows of the window', () => {
    it('counts only what was sent to be written', () => {
        const queue = view(
            importRow('read', { state: 'ready' }),
            importRow('cut', { state: 'unreadable' }),
        );

        expect(queue.stage).toBe('idle');
        expect(queue.total).toBe(0);
    });

    it('goes on while something waits, a running document counting what it has written', () => {
        const queue = view(
            importRow('a', { state: 'done' }),
            importRow('b', { state: 'running', written: { done: 1, total: 2 } }),
            importRow('c', { state: 'waiting' }),
            importRow('d', { state: 'failed' }),
        );

        expect(queue.stage).toBe('working');
        expect(queue.count).toEqual({ done: 1, total: 4 });
        expect([queue.failed, queue.total]).toEqual([1, 4]);
        expect(queue.progress).toBe(2.5 / 4);
        expect(queue.ids).toEqual(['a', 'b', 'c', 'd']);
    });

    it('counts what is inside of a document that goes alone, once that is known', () => {
        const written = { done: 12, total: 80 };

        expect(view(importRow('a', { state: 'running', written })).count).toEqual(written);
        expect(view(importRow('a', { state: 'running' })).count).toEqual({ done: 0, total: 1 });
        expect(
            view(importRow('a', { state: 'done', written: { done: 0, total: 0 } })).count,
        ).toEqual({ done: 1, total: 1 });
    });

    it('lists only what was left out once nothing else is to be done', () => {
        const queue = view(importRow('a', { state: 'done' }), importRow('b', { state: 'failed' }));

        expect(queue.stage).toBe('broken');
        expect(queue.ids).toEqual(['b']);
        expect(queue.progress).toBe(0);
    });

    it('is finished when every document is in', () => {
        const queue = view(importRow('a', { state: 'done', landed: LANDED }));

        expect(queue.stage).toBe('finished');
        expect(queue.progress).toBe(1);
    });

    it('stops the arrows at the rows with something to press', () => {
        const queue = view(
            importRow('a', { state: 'done', landed: LANDED }),
            importRow('b', { state: 'done' }),
            importRow('c', { state: 'failed' }),
            importRow('d', { state: 'running' }),
        );

        expect(queue.stops).toEqual(['a', 'c']);
    });

    it('leads only to a collection or to a workspace of its own', () => {
        const nowhere = { workspaceId: 'shop', collection: null };

        expect(leadsSomewhere(importRow('a', { state: 'done' }))).toBe(false);
        expect(leadsSomewhere(importRow('b', { state: 'done', landed: nowhere }))).toBe(false);
        expect(
            leadsSomewhere(importRow('c', { state: 'done', landed: nowhere, holds: 'workspace' })),
        ).toBe(true);
        expect(leadsSomewhere(importRow('d', { state: 'running', landed: LANDED }))).toBe(false);
    });
});

describe('the queue store of the window', () => {
    it('brings the card out at each start and remembers what opens a workspace', () => {
        queueStore.setState(queueStore.getInitialState(), true);
        queueStore.getState().flip();
        queueStore.getState().setLine('a');
        queueStore.getState().started(['a'], false);

        expect(queueStore.getState()).toMatchObject({ hidden: false, line: null, opening: [] });

        queueStore.getState().started(['b', 'c'], true);
        queueStore.getState().started(['d'], true);
        queueStore.getState().opened('b');

        expect(queueStore.getState().opening).toEqual([new Set(['d'])]);
    });
});
