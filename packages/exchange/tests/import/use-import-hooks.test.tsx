import { failure, success, type ImportAdded, type Result } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useImportAdd } from '../../src/import/hooks/useImportAdd.js';
import { useImportStart } from '../../src/import/hooks/useImportStart.js';
import { useListedRows } from '../../src/import/hooks/useListedRows.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';
import { queueStore } from '../../src/queue/queue-store.js';

import { importRow } from '../support/import-rows.js';
import { AppProviders } from '../support/providers.js';

/** Main holding the answer to every way asked for, in the order they were. */
function heldAnswers(): ((result: Result<ImportAdded>) => Promise<void>)[] {
    const answers: ((result: Result<ImportAdded>) => Promise<void>)[] = [];

    vi.spyOn(bridge.import, 'add').mockImplementation(() => {
        const { promise, resolve } = Promise.withResolvers<Result<ImportAdded>>();

        answers.push((result) =>
            act(async () => {
                resolve(result);
                await promise;
            }),
        );

        return promise;
    });

    return answers;
}

beforeEach(() => {
    importRowsStore.setState(importRowsStore.getInitialState(), true);
    vi.spyOn(bridge.import, 'start').mockResolvedValue(success({}));
    vi.spyOn(bridge.import, 'forget').mockResolvedValue(success({}));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the documents the dialog lists (useListedRows)', () => {
    it('leaves to the card the ones already queued', () => {
        importRowsStore
            .getState()
            .apply({ rows: [importRow('a'), importRow('b', { state: 'running' })], gone: [] });

        const { result } = renderHook(() => useListedRows());

        expect(result.current.map((row) => row.id)).toEqual(['a']);
    });
});

describe('the way documents are added (useImportAdd)', () => {
    it('says every way that waits, each until its own documents are found', async () => {
        const answers = heldAnswers();
        const { result } = renderHook(() => useImportAdd('workspace'), { wrapper: AppProviders });

        act(() => {
            result.current.add('folder');
            result.current.add([]);
        });

        expect(result.current.asking).toEqual(['folder', 'drop']);
        expect(bridge.import.add).toHaveBeenCalledWith({
            door: { scope: 'workspace' },
            from: 'folder',
        });

        await answers[1]?.(success({ added: 0 }));

        expect(result.current.asking).toEqual(['folder']);

        await answers[0]?.(success({ added: 0 }));

        expect(result.current.asking).toEqual([]);
    });

    it('waits until what was found is in the list', async () => {
        const answers = heldAnswers();
        const listed: number[] = [];

        vi.spyOn(bridge.import, 'rows').mockResolvedValue(
            success({ rows: [importRow('a', { state: 'reading' })] }),
        );
        const { result } = renderHook(
            () => {
                const addition = useImportAdd('workspace');

                if (addition.asking.length === 0) {
                    listed.push(importRowsStore.getState().ids.length);
                }

                return addition;
            },
            { wrapper: AppProviders },
        );

        act(() => {
            result.current.add('files');
        });
        await answers[0]?.(success({ added: 1 }));

        expect(result.current.asking).toEqual([]);
        expect([listed[0], listed.at(-1)]).toEqual([0, 1]);
    });

    it('says why the last ones were not taken until more are added', async () => {
        const answers = heldAnswers();
        const { result } = renderHook(() => useImportAdd('workspace'), { wrapper: AppProviders });

        act(() => {
            result.current.add('files');
        });
        await answers[0]?.(success({ added: null, over: 1024 }));

        expect(result.current.refused).toEqual({ over: 1024 });
        expect(result.current.asking).toEqual([]);

        act(() => {
            result.current.add('files');
        });

        expect(result.current.refused).toBeNull();

        await answers[1]?.(failure('unknown', 'broke'));

        expect(result.current.refused).toEqual({ code: 'unknown' });
    });

    it('adds nothing to a collection while no workspace is open', () => {
        vi.spyOn(bridge.import, 'add').mockResolvedValue(success({ added: 0 }));
        const { result } = renderHook(() => useImportAdd('collection'), { wrapper: AppProviders });

        act(() => {
            result.current.add('folder');
        });

        expect(bridge.import.add).not.toHaveBeenCalled();
    });
});

describe('the start of an import (useImportStart)', () => {
    it('starts once however many times it is asked', async () => {
        const close = vi.fn();

        importRowsStore.getState().apply({ rows: [importRow('a')], gone: [] });
        const { result } = renderHook(
            () =>
                useImportStart({
                    onClose: close,
                    reading: false,
                    scope: 'collection',
                    trouble: 0,
                }),
            { wrapper: AppProviders },
        );

        await act(async () => {
            result.current.start();
            result.current.start();
            await Promise.resolve();
        });

        expect(bridge.import.start).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['workspace', 'collection', 1],
        ['collection', 'workspace', 1],
        ['collection', 'collection', 0],
    ] as const)(
        'through the door of a %s, takes the person to where a %s lands %i times',
        async (scope, holds, times) => {
            importRowsStore.getState().apply({ rows: [importRow('a', { holds })], gone: [] });
            queueStore.setState(queueStore.getInitialState(), true);
            const { result } = renderHook(
                () => useImportStart({ onClose: vi.fn(), reading: false, scope, trouble: 0 }),
                { wrapper: AppProviders },
            );

            await act(async () => {
                result.current.start();
                await Promise.resolve();
            });

            expect(queueStore.getState().opening).toHaveLength(times);
        },
    );
});
