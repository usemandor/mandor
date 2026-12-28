import { describe, expect, it } from 'vitest';

import {
    closeAllToasts,
    closeToast,
    durationFor,
    enqueueToast,
    type ToastSpec,
} from '../../src/lib/toast-queue.js';
import type { ToastRequest } from '../../src/index.js';

function queued(...keys: string[]): readonly ToastSpec[] {
    return keys.reduce<readonly ToastSpec[]>(
        (current, key) => enqueueToast(current, request(key, key), `t-${key}`),
        [],
    );
}

function standing(queue: readonly ToastSpec[]): string[] {
    return queue.filter((toast) => toast.open).map((toast) => toast.key);
}

function request(title: string, key?: string): ToastRequest {
    return { key, title, tone: 'error' };
}

describe('the toast queue', () => {
    /** An error is the only notice that waits for the reader instead of the clock. */
    it('leaves the error without expiry and gives every other tone one', () => {
        expect(durationFor('error')).toBe(Number.POSITIVE_INFINITY);
        expect(durationFor('warning')).toBeGreaterThan(durationFor('info'));
        // A notice with a way back stays long enough to reach for it.
        expect(durationFor('removed')).toBeGreaterThan(durationFor('warning'));
        expect(durationFor('success')).toBeLessThan(Number.POSITIVE_INFINITY);
    });

    it('keeps every notice standing while three fit', () => {
        expect(standing(queued('a', 'b', 'c'))).toEqual(['a', 'b', 'c']);
    });

    /** The oldest leaves, shut and still listed so it can fade out. */
    it('shuts the oldest when a fourth arrives', () => {
        const queue = queued('a', 'b', 'c', 'd');

        expect(queue.map((toast) => toast.open)).toEqual([false, true, true, true]);
    });

    it('clears the shut ones when the next arrives, and never counts them', () => {
        const queue = enqueueToast(closeToast(queued('a', 'b', 'c'), 't-b'), request('d'), 't-d');

        expect(queue.map((toast) => toast.id)).toEqual(['t-a', 't-c', 't-d']);
        expect(queue.every((toast) => toast.open)).toBe(true);
    });

    /** A notice that was closed is gone: its repeat is a new one, not the second of it. */
    it('starts the count again for a notice raised after it was closed', () => {
        const again = enqueueToast(closeToast(queued('a'), 't-a'), request('a', 'a'), 't-new');

        expect(again).toMatchObject([{ count: 1, id: 't-new', open: true }]);
    });

    it('shuts every notice at once', () => {
        expect(standing(closeAllToasts(queued('a', 'b')))).toEqual([]);
    });

    /** Fifteen equal failures are one notice that says so, not a wall. */
    it('folds a repeated key into the toast already on screen', () => {
        const first = enqueueToast(
            [],
            { ...request('No se pudo guardar', 'save'), detail: 'a' },
            't1',
        );
        const again = enqueueToast(
            first,
            { ...request('No se pudo guardar', 'save'), detail: 'b' },
            't2',
        );

        expect(again).toHaveLength(1);
        expect(again[0]).toMatchObject({ count: 2, detail: 'b', id: 't2', key: 'save' });
    });

    it('stacks the notices whose keys differ', () => {
        const queue = enqueueToast(
            enqueueToast([], request('Uno', 'a'), 't1'),
            request('Dos', 'b'),
            't2',
        );

        expect(queue.map((toast) => toast.id)).toEqual(['t1', 't2']);
    });

    /** Without a key the tone and the title say what it is. */
    it('groups by tone and title when no key is given', () => {
        const same = enqueueToast(enqueueToast([], request('Falló'), 't1'), request('Falló'), 't2');
        const other = enqueueToast(enqueueToast([], request('Falló'), 't1'), request('Otro'), 't2');

        expect(same).toHaveLength(1);
        expect(other).toHaveLength(2);
    });

    it('keeps the place of the folded toast among the others', () => {
        const folded = enqueueToast(queued('a', 'b', 'c'), request('b', 'b'), 't-new');

        expect(folded.map((toast) => toast.key)).toEqual(['a', 'b', 'c']);
        expect(folded[1]?.count).toBe(2);
    });
});

describe('a notice that says where something stands', () => {
    it('takes the place of the one with its key and is not counted', () => {
        const first = enqueueToast([], { ...request('1 file', 'k'), replaces: true }, 't1');
        const second = enqueueToast(first, { ...request('2 files', 'k'), replaces: true }, 't2');

        expect(second).toHaveLength(1);
        expect(second[0]).toMatchObject({ count: 1, title: '2 files' });
    });
});
