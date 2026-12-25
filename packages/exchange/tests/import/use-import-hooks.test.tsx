import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useImportAdd } from '../../src/import/hooks/useImportAdd.js';
import { useImportStart } from '../../src/import/hooks/useImportStart.js';
import { useListedRows } from '../../src/import/hooks/useListedRows.js';
import { importRowsStore } from '../../src/import/import-rows-store.js';

import { importRow } from '../support/import-rows.js';
import { AppProviders } from '../support/providers.js';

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
    it('says which way is waiting until main answers, and tells a failure', async () => {
        const answers: (() => void)[] = [];

        vi.spyOn(bridge.import, 'add').mockImplementation(
            () =>
                new Promise((resolve) => {
                    answers.push(() => {
                        resolve(failure('import-too-large', 'too large'));
                    });
                }),
        );
        const { result } = renderHook(() => useImportAdd('workspace'), { wrapper: AppProviders });

        act(() => {
            result.current.add('files');
        });

        expect(result.current.asking).toBe('files');
        expect(bridge.import.add).toHaveBeenCalledWith({
            door: { scope: 'workspace' },
            from: 'files',
        });

        await act(async () => {
            answers[0]?.();
            await Promise.resolve();
        });

        expect(result.current.asking).toBeNull();
        expect(byPart('toast', document.body).dataset['tone']).toBe('error');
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
        const { result } = renderHook(() => useImportStart('collection', close, false), {
            wrapper: AppProviders,
        });

        await act(async () => {
            result.current.start();
            result.current.start();
            await Promise.resolve();
        });

        expect(bridge.import.start).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledTimes(1);
    });
});
