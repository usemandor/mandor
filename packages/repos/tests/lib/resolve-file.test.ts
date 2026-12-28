import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { conflictsPageStore } from '../../src/lib/conflicts-page-store.js';
import { readConflict } from '../../src/lib/read-conflict.js';
import { resolveFile } from '../../src/lib/resolve-file.js';
import { detailOf, forgetPage, summaryOf } from '../support/conflict-fixtures.js';

const FIRST = summaryOf();

afterEach(() => {
    vi.restoreAllMocks();
    forgetPage();
    shellStore.getState().reset();
});

describe('reading a file with the picks so far (read-conflict)', () => {
    it('keeps the newest reading when two answer out of order', async () => {
        const answers: (() => void)[] = [];

        vi.spyOn(bridge.conflict, 'read').mockImplementation(
            () =>
                new Promise((resolve) => {
                    const name = String(answers.length);

                    answers.push(() => {
                        resolve(success(detailOf({ name })));
                    });
                }),
        );

        const both = [readConflict(FIRST.id, {}), readConflict(FIRST.id, { url: 'ours' })];

        answers[1]?.();
        answers[0]?.();
        await Promise.all(both);

        expect(conflictsPageStore.getState().details[FIRST.id]?.name).toBe('1');
    });

    it('says it could not read, and keeps nothing', async () => {
        vi.spyOn(bridge.conflict, 'read').mockResolvedValue(failure('unknown', 'no'));

        await expect(readConflict(FIRST.id, {})).resolves.toBe(false);
        expect(conflictsPageStore.getState().details).toEqual({});
    });
});

describe('answering a file (resolve-file)', () => {
    it('sends once, however many times it is asked while on its way', async () => {
        const resolve = vi.spyOn(bridge.conflict, 'resolve');

        shellStore.getState().setConflicts([FIRST]);

        await Promise.all([resolveFile(FIRST.id), resolveFile(FIRST.id)]);

        expect(resolve).toHaveBeenCalledTimes(1);
        expect(shellStore.getState().conflicts).toEqual([]);
    });

    it('gives the code back and lets the file wait again when refused', async () => {
        vi.spyOn(bridge.conflict, 'resolve').mockResolvedValue(failure('unknown', 'no'));
        shellStore.getState().setConflicts([FIRST]);

        await expect(resolveFile(FIRST.id)).resolves.toBe('unknown');
        expect(conflictsPageStore.getState().sent).toEqual([]);
        expect(shellStore.getState().conflicts).toEqual([FIRST]);
    });
});
