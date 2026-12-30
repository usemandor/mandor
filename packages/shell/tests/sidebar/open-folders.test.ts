import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useOpenFolders } from '../../src/hooks/useOpenFolders.js';
import { shellStore } from '../../src/shell-store.js';
import {
    ancestorFolders,
    movedFolders,
    standingFolders,
    withFolders,
    withoutBranch,
    withoutFolder,
} from '../../src/sidebar/open-folders.js';
import { NO_OPEN_FOLDERS } from '../../src/sidebar/open-folders.slice.js';

const OPEN = ['pagos', 'pagos/v1', 'pagosviejos'];

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    cleanup();
});

describe('the folders a tree keeps open', () => {
    it('names the folders above a path, the outer one first', () => {
        expect(ancestorFolders('pagos/v1/cobros')).toEqual(['pagos', 'pagos/v1']);
        expect(ancestorFolders('pagos')).toEqual([]);
    });

    it('opens each folder once, and answers the same list when nothing changes', () => {
        expect(withFolders(OPEN, ['usuarios', 'pagos'])).toEqual([...OPEN, 'usuarios']);
        expect(withFolders(OPEN, ['pagos'])).toBe(OPEN);
        expect(withoutFolder(OPEN, 'usuarios')).toBe(OPEN);
    });

    it('closes one folder alone, or with all it holds and nothing that only starts like it', () => {
        expect(withoutFolder(OPEN, 'pagos')).toEqual(['pagos/v1', 'pagosviejos']);
        expect(withoutBranch(OPEN, 'pagos')).toEqual(['pagosviejos']);
        expect(withoutBranch(OPEN, 'usuarios')).toBe(OPEN);
    });

    it('forgets what no longer stands', () => {
        expect(standingFolders(OPEN, ['pagos', 'otro'])).toEqual(['pagos']);
        expect(standingFolders(OPEN, OPEN)).toBe(OPEN);
    });

    it('takes a renamed or moved folder along with what it holds', () => {
        expect(movedFolders(OPEN, [{ from: 'pagos', to: 'archivo/pagos' }])).toEqual([
            'archivo/pagos',
            'archivo/pagos/v1',
            'pagosviejos',
        ]);
        expect(movedFolders(OPEN, [{ from: 'usuarios', to: 'gente' }])).toBe(OPEN);
    });
});

describe('the open folders in the window', () => {
    function open(workspaceId: string, paths: string[]): void {
        shellStore
            .getState()
            .changeOpenFolders(workspaceId, 'docs', (before) => withFolders(before, paths));
    }

    it('starts with every folder closed', () => {
        const { result } = renderHook(() => useOpenFolders('events', 'docs'));

        expect(result.current).toBe(NO_OPEN_FOLDERS);
    });

    it('keeps them by workspace and tree', () => {
        const { result } = renderHook(() => useOpenFolders('events', 'docs'));

        act(() => {
            open('events', ['guides']);
            open('billing', ['other']);
        });

        expect(result.current).toEqual(['guides']);
        expect(shellStore.getState().openFolders['billing']?.['docs']).toEqual(['other']);
    });

    it('leaves the state alone for a change that changes nothing', () => {
        open('events', ['guides']);

        const before = shellStore.getState().openFolders;

        open('events', ['guides']);

        expect(shellStore.getState().openFolders).toBe(before);
    });

    it('starts over when the origin closes', () => {
        open('events', ['guides']);
        shellStore.getState().closeOrigin();

        expect(shellStore.getState().openFolders).toEqual({});
    });
});
