import { bridge } from '@mandor/shell';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAppearanceInMain } from '../../src/hooks/useAppearanceInMain.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('what main draws of the window', () => {
    it('is told which appearance to follow, when it mounts and at each change', () => {
        const told = vi.spyOn(bridge.app, 'configureAppearance');
        const view = renderHook(
            (source: 'system' | 'dark') => {
                useAppearanceInMain(source);
            },
            { initialProps: 'system' },
        );

        view.rerender('dark');

        expect(told.mock.calls).toEqual([[{ source: 'system' }], [{ source: 'dark' }]]);
    });
});
