import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useLimitBytes } from '../../src/hooks/useLimitBytes.js';
import { PREFERENCE_STORAGE_KEY } from '../../src/preferences-storage.js';
import { PreferencesProvider } from '../../src/preferences-context.js';

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe('the size limit a window reads', () => {
    it('is the shipped one, in bytes, until the reader chooses another', () => {
        const { result } = renderHook(() => useLimitBytes('limits.formatMb'), {
            wrapper: PreferencesProvider,
        });

        expect(result.current).toBe(5 * 1_048_576);
    });

    it('is the one the reader chose', () => {
        window.localStorage.setItem(
            PREFERENCE_STORAGE_KEY,
            JSON.stringify({ 'limits.hexMb': '5' }),
        );
        const { result } = renderHook(() => useLimitBytes('limits.hexMb'), {
            wrapper: PreferencesProvider,
        });

        expect(result.current).toBe(5 * 1_048_576);
    });
});
