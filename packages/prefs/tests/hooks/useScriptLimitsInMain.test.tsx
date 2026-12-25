import { windowBridge } from '@mandor/ipc/testing';
import { resolvePreferenceValues } from '@mandor/schema';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useScriptLimitsInMain } from '../../src/hooks/useScriptLimitsInMain.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('useScriptLimitsInMain', () => {
    it('tells main the limits at the start and at every change, and only then', () => {
        const configure = vi.spyOn(windowBridge().scripts, 'configure');
        const factory = resolvePreferenceValues({});
        const { rerender } = renderHook(useScriptLimitsInMain, { initialProps: factory });

        rerender({ ...factory });
        rerender({ ...factory, 'scripts.maxBodyMb': '25' });

        expect(configure.mock.calls).toEqual([
            [{ maxSeconds: 5, maxBodyMb: 2 }],
            [{ maxSeconds: 5, maxBodyMb: 25 }],
        ]);
    });
});
