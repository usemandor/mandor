import type { ExportProgress } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tellProgress } from '../../src/export/export-progress.js';

let pushed: ExportProgress[];

function states(): string[][] {
    return pushed.map(({ documents }) => documents.map(({ state }) => state));
}

function told(names: readonly string[]): ReturnType<typeof tellProgress> {
    return tellProgress(names, (progress) => pushed.push(progress));
}

beforeEach(() => {
    vi.useFakeTimers();
    pushed = [];
});

afterEach(() => {
    vi.useRealTimers();
});

describe('telling how far an export is', () => {
    it('tells the whole list at once, in order, all waiting', () => {
        told(['Pagos', 'Pagos']);

        expect(pushed).toEqual([
            {
                documents: [
                    { name: 'Pagos', state: 'waiting' },
                    { name: 'Pagos', state: 'waiting' },
                ],
            },
        ]);
    });

    it('tells no more than once every 100 ms, with all that changed meanwhile', () => {
        const progress = told(['a', 'b']);

        progress.mark(0, 'running');
        progress.mark(0, 'done');
        progress.mark(1, 'running');
        vi.advanceTimersByTime(99);

        expect(pushed).toHaveLength(1);

        vi.advanceTimersByTime(1);

        expect(states()).toEqual([
            ['waiting', 'waiting'],
            ['done', 'running'],
        ]);
    });

    it('tells on the spot what changes after a quiet while, before the work goes on', () => {
        const progress = told(['a']);

        vi.advanceTimersByTime(500);
        progress.mark(0, 'running');

        expect(states()).toEqual([['waiting'], ['running']]);
    });

    it('takes thousands of documents in a few pushes', () => {
        const names = Array.from({ length: 3000 }, (_, index) => String(index));
        const progress = told(names);

        for (const [index] of names.entries()) {
            progress.mark(index, 'done');
        }

        vi.advanceTimersByTime(1000);

        expect(pushed).toHaveLength(2);
    });

    it('says nothing more once closed', () => {
        const progress = told(['a']);

        progress.mark(0, 'done');
        progress.close();
        vi.advanceTimersByTime(1000);

        expect(pushed).toHaveLength(1);
    });
});
