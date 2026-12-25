import { windowBridge } from '@mandor/ipc/testing';
import { resolvePreferenceValues } from '@mandor/schema';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useUpdatesInMain } from '../../src/hooks/useUpdatesInMain.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('useUpdatesInMain', () => {
    it('tells main the choice at the start and at every change, and only then', () => {
        const configure = vi.spyOn(windowBridge().update, 'configure');
        const factory = resolvePreferenceValues({ app: { 'updates.mode': 'notify' } });
        const { rerender } = renderHook(useUpdatesInMain, { initialProps: factory });

        rerender({ ...factory });
        rerender({ ...factory, 'updates.channel': 'beta' });

        expect(configure.mock.calls).toEqual([
            [{ mode: 'notify', channel: 'stable' }],
            [{ mode: 'notify', channel: 'beta' }],
        ]);
    });
});
