import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { changesPageStore } from '../../src/lib/changes-page-store.js';
import { letGoIfSlow } from '../../src/lib/let-go-if-slow.js';
import { detailOfChange } from '../support/change-fixtures.js';

const HELD = { of: 'team', key: 'one', value: detailOfChange() };

beforeEach(() => {
    vi.useFakeTimers();
    changesPageStore.getState().hold('change', HELD);
});

afterEach(() => {
    vi.useRealTimers();
    changesPageStore.getState().reset();
});

describe('the last answer while another is asked for', () => {
    it('stands in for a moment, and goes when the new one takes long', () => {
        letGoIfSlow('change', 'two');

        vi.advanceTimersByTime(299);
        expect(changesPageStore.getState().change).toBe(HELD);
        vi.advanceTimersByTime(1);
        expect(changesPageStore.getState().change).toBeNull();
    });

    it('stays however long it takes, when it is the same one read again', () => {
        letGoIfSlow('change', 'one');
        vi.advanceTimersByTime(60_000);

        expect(changesPageStore.getState().change).toBe(HELD);
    });

    it('stays once the wait is called off', () => {
        const inTime = letGoIfSlow('change', 'two');

        inTime();
        vi.advanceTimersByTime(60_000);

        expect(changesPageStore.getState().change).toBe(HELD);
    });
});
