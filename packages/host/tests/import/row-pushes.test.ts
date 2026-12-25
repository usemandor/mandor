import type { ImportRow, ImportRowsChanged } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRowPushes, ROW_PUSH_EVERY_MS } from '../../src/import/row-pushes.js';

function row(id: string): ImportRow {
    return { id } as ImportRow;
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('the pushes of the rows that changed', () => {
    it('tells what changed and what left together, once per interval', () => {
        const told: ImportRowsChanged[] = [];
        const pushes = createRowPushes(row);
        const stop = pushes.subscribe((push) => told.push(push));

        pushes.changed('a');
        pushes.changed('a');
        pushes.changed('b');
        pushes.gone('b');
        pushes.gone('c');

        expect(told).toEqual([]);

        vi.advanceTimersByTime(ROW_PUSH_EVERY_MS);

        expect(told).toEqual([{ rows: [row('a')], gone: ['b', 'c'] }]);

        pushes.changed('a');
        stop();
        vi.advanceTimersByTime(ROW_PUSH_EVERY_MS);

        expect(told).toHaveLength(1);
    });
});
