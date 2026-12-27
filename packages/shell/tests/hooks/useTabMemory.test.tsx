import { ROOT_GROUP_ID } from '@mandor/ipc';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useTabMemory } from '../../src/hooks/useTabMemory.js';
import { shellStore } from '../../src/shell-store.js';
import { memoryOfTab } from '../../src/tab/tab-memories.js';

const ONE = { id: 'one', kind: 'doc', resource: 'mandor://demo/payments/doc/one.md' };
const TWO = { id: 'two', kind: 'doc', resource: 'mandor://demo/payments/doc/two.md' };

const SHOWN = { isVisible: true };
const OFF_SCREEN = { isVisible: false };

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().openTab(ROOT_GROUP_ID, ONE);
});

describe('useTabMemory', () => {
    it('gives the memory of the tab, which is drawn', () => {
        const { result } = renderHook(() => useTabMemory('one', SHOWN));

        expect(result.current).toBe(memoryOfTab('one'));
        expect(result.current.leaving).toBe(false);
    });

    it('says a tab that another one covers is off screen to come back to', () => {
        const { result, unmount } = renderHook(() => useTabMemory('one', SHOWN));

        shellStore.getState().openTab(ROOT_GROUP_ID, TWO);
        unmount();

        expect([result.current.leaving, result.current.hidden]).toEqual([true, true]);
    });

    it('says a tab still in front, as in a rebuild of the grid, is not hidden', () => {
        const { result, unmount } = renderHook(() => useTabMemory('one', SHOWN));

        unmount();

        expect([result.current.leaving, result.current.hidden]).toEqual([true, false]);
    });

    it('says a panel hidden while its tab stays in front, as in a maximize, is hidden', () => {
        const { result, unmount } = renderHook(() => useTabMemory('one', OFF_SCREEN));

        unmount();

        expect([result.current.leaving, result.current.hidden]).toEqual([true, true]);
    });
});
