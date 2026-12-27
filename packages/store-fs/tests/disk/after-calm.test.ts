import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { afterCalm } from '../../src/disk/after-calm.js';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('running something once things are quiet', () => {
    it('runs once for every mark of a burst, after the last thing that stirred', () => {
        const run = vi.fn();
        const calm = afterCalm(100, run);

        calm.mark();
        vi.advanceTimersByTime(60);
        calm.mark();
        vi.advanceTimersByTime(60);
        calm.stir();
        vi.advanceTimersByTime(99);

        expect(run).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);

        expect(run).toHaveBeenCalledTimes(1);

        calm.mark();
        vi.advanceTimersByTime(100);

        expect(run).toHaveBeenCalledTimes(2);
    });

    it('asks for nothing when things only stir', () => {
        const run = vi.fn();
        const calm = afterCalm(100, run);

        calm.stir();

        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(1000);
        expect(run).not.toHaveBeenCalled();
    });

    it('drops what was marked once disposed', () => {
        const run = vi.fn();
        const calm = afterCalm(100, run);

        calm.mark();
        calm.dispose();
        calm.stir();
        vi.advanceTimersByTime(1000);

        expect(run).not.toHaveBeenCalled();
    });
});
