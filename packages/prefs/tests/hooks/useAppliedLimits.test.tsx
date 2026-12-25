import { windowBridge } from '@mandor/ipc/testing';
import { resolvePreferenceValues } from '@mandor/schema';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAppliedLimits } from '../../src/hooks/useAppliedLimits.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the limits of the settings that main holds to', () => {
    it('are handed over once the window is up, and again at each change', () => {
        const configure = vi.spyOn(windowBridge().limits, 'configure');
        const view = renderHook(
            (values) => {
                useAppliedLimits(values);
            },
            { initialProps: resolvePreferenceValues({}) },
        );

        view.rerender(resolvePreferenceValues({}));

        expect(configure).toHaveBeenCalledExactlyOnceWith({
            importFileMb: 256,
            importBatchMb: 1024,
            importReadSeconds: 60,
            schemaMb: 16,
            searchFileMb: 1,
            searchResults: 500,
        });

        view.rerender(resolvePreferenceValues({ app: { 'limits.schemaMb': '64' } }));

        expect(configure).toHaveBeenLastCalledWith(expect.objectContaining({ schemaMb: 64 }));
    });
});
