import { beforeEach, describe, expect, it } from 'vitest';

import {
    liveOperationsStore,
    NO_LIVE_OPERATIONS,
} from '../../../src/renderer/operation-composer/live-operations-store.js';

const TICK = { name: 'Tick', operationId: 'op-1', startedAt: 1 };
const TOCK = { name: null, operationId: 'op-2', startedAt: 2 };

beforeEach(() => {
    liveOperationsStore.getState().reset();
});

describe('the live operations store', () => {
    it('lists the operations of a connection in the order they started', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().begin('alpha', TOCK);
        liveOperationsStore.getState().begin('beta', TICK);

        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([TICK, TOCK]);
        expect(liveOperationsStore.getState().byConnection['beta']).toEqual([TICK]);
    });

    it('drops one operation and leaves the rest of its connection', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().begin('alpha', TOCK);
        liveOperationsStore.getState().end('alpha', 'op-1');

        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([TOCK]);
    });

    it('forgets a connection whole, and answers an end for one it never heard of', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().clear('alpha');
        liveOperationsStore.getState().end('gamma', 'op-1');

        expect(liveOperationsStore.getState().byConnection['alpha']).toBeUndefined();
        expect(liveOperationsStore.getState().byConnection['gamma']).toEqual([]);
        expect(NO_LIVE_OPERATIONS).toEqual([]);
    });
});

describe('the operations that ended lately', () => {
    it('remembers the name of one that ended, and nothing else about it', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().begin('alpha', TOCK);
        liveOperationsStore.getState().end('alpha', 'op-1');
        liveOperationsStore.getState().end('alpha', 'op-2');

        expect(liveOperationsStore.getState().recentlyEnded['alpha']).toEqual(
            new Map([
                ['op-1', 'Tick'],
                ['op-2', null],
            ]),
        );
    });

    it('has nothing to remember about an operation it never held, or one that already ended', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().end('alpha', 'op-1');
        liveOperationsStore.getState().end('alpha', 'op-1');
        liveOperationsStore.getState().end('gamma', 'op-9');

        expect(liveOperationsStore.getState().recentlyEnded['alpha']).toEqual(
            new Map([['op-1', 'Tick']]),
        );
        expect(liveOperationsStore.getState().recentlyEnded['gamma']).toBeUndefined();
    });

    /** The memory stays flat however long the connection lives: fifty per connection, the oldest leaving. */
    it('keeps the last fifty of a connection, the oldest leaving first, and each connection apart', () => {
        for (let each = 0; each <= 50; each += 1) {
            liveOperationsStore.getState().begin('alpha', {
                name: `Op ${String(each)}`,
                operationId: `op-${String(each)}`,
                startedAt: each,
            });
            liveOperationsStore.getState().end('alpha', `op-${String(each)}`);
        }

        liveOperationsStore.getState().begin('beta', TICK);
        liveOperationsStore.getState().end('beta', 'op-1');

        const alpha = liveOperationsStore.getState().recentlyEnded['alpha'];

        expect(alpha?.size).toBe(50);
        expect(alpha?.has('op-0')).toBe(false);
        expect([...(alpha?.keys() ?? [])]).toEqual(
            Array.from({ length: 50 }, (_, each) => `op-${String(each + 1)}`),
        );
        expect(liveOperationsStore.getState().recentlyEnded['beta']?.size).toBe(1);
    });

    it('forgets them with the connection, and all of them on reset', () => {
        liveOperationsStore.getState().begin('alpha', TICK);
        liveOperationsStore.getState().begin('beta', TICK);
        liveOperationsStore.getState().end('alpha', 'op-1');
        liveOperationsStore.getState().end('beta', 'op-1');
        liveOperationsStore.getState().clear('alpha');

        expect(liveOperationsStore.getState().recentlyEnded['alpha']).toBeUndefined();
        expect(liveOperationsStore.getState().recentlyEnded['beta']?.get('op-1')).toBe('Tick');

        liveOperationsStore.getState().reset();

        expect(liveOperationsStore.getState().recentlyEnded).toEqual({});
    });
});

describe('a gRPC call on the list', () => {
    const CALL = { method: 'shop.Orders/Talk', sending: true, waiting: false };

    it('changes what it says of itself, and leaves the others as they were', () => {
        liveOperationsStore.getState().begin('alpha', { ...TICK, call: CALL });
        liveOperationsStore.getState().begin('alpha', TOCK);
        liveOperationsStore.getState().update('alpha', 'op-1', { waiting: true });

        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([
            { ...TICK, call: { ...CALL, waiting: true } },
            TOCK,
        ]);
    });
});
